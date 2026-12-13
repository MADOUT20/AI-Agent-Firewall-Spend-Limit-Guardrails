// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
}

contract AgentGuardVault {
    error NotOwner();
    error NotAgent();
    error InvalidAddress();
    error InvalidPolicy();
    error VaultPaused();
    error DestinationNotAllowlisted();
    error ExceedsDailyLimit();
    error VelocityExceeded();
    error ExceedsVaultBalance();
    error TransactionNotPending();
    error TokenTransferFailed();

    uint256 private constant WINDOW = 60;
    uint16 private constant MAX_VELOCITY_LIMIT = 1000;

    address public owner;
    address public agent;
    IERC20Minimal public immutable token;
    uint256 public perTxCap;
    uint256 public dailyLimit;
    uint256 public dailySpent;
    uint256 public currentDay;
    uint16 public velocityLimit;
    uint16 private recentHead;
    uint16 private recentCount;
    bool public vaultPaused;
    bool public strictAllowlist = true;
    uint256 public nextTxId = 1;

    uint64[1000] private recentTimestamps;
    mapping(address => bool) public allowlist;

    struct PendingTx {
        address destination;
        uint256 amount;
        bool exists;
    }

    mapping(uint256 => PendingTx) public pendingTransactions;

    event PolicyUpdated(
        uint256 perTxCap,
        uint256 dailyLimit,
        uint16 velocityLimit,
        bool strictAllowlist
    );
    event PauseUpdated(bool paused);
    event AllowlistUpdated(address indexed destination, bool enabled);
    event AgentUpdated(address indexed agent);
    event AgentTxExecuted(uint256 indexed txId, address indexed destination, uint256 amount);
    event AgentTxPending(uint256 indexed txId, address indexed destination, uint256 amount);
    event PendingTxResolved(uint256 indexed txId, bool approved);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyAgent() {
        if (msg.sender != agent) revert NotAgent();
        _;
    }

    constructor(
        address tokenAddress,
        address agentAddress,
        uint256 initialPerTxCap,
        uint256 initialDailyLimit,
        uint16 initialVelocityLimit
    ) {
        if (tokenAddress == address(0) || agentAddress == address(0)) revert InvalidAddress();
        if (
            initialPerTxCap == 0 || initialDailyLimit == 0
                || initialVelocityLimit > MAX_VELOCITY_LIMIT
        ) revert InvalidPolicy();

        owner = msg.sender;
        agent = agentAddress;
        token = IERC20Minimal(tokenAddress);
        perTxCap = initialPerTxCap;
        dailyLimit = initialDailyLimit;
        velocityLimit = initialVelocityLimit;
        currentDay = block.timestamp / 1 days;
    }

    function vaultBalance() external view returns (uint256) {
        return token.balanceOf(address(this));
    }

    function recentBurstCount() external view returns (uint16) {
        return recentCount;
    }

    function setPaused(bool paused) external onlyOwner {
        vaultPaused = paused;
        emit PauseUpdated(paused);
    }

    function setPolicy(
        uint256 newPerTxCap,
        uint256 newDailyLimit,
        uint16 newVelocityLimit,
        bool newStrictAllowlist
    ) external onlyOwner {
        if (
            newPerTxCap == 0 || newDailyLimit == 0
                || newVelocityLimit > MAX_VELOCITY_LIMIT
        ) revert InvalidPolicy();
        perTxCap = newPerTxCap;
        dailyLimit = newDailyLimit;
        velocityLimit = newVelocityLimit;
        strictAllowlist = newStrictAllowlist;
        emit PolicyUpdated(newPerTxCap, newDailyLimit, newVelocityLimit, newStrictAllowlist);
    }

    function setAllowlist(address destination, bool enabled) external onlyOwner {
        if (destination == address(0)) revert InvalidAddress();
        allowlist[destination] = enabled;
        emit AllowlistUpdated(destination, enabled);
    }

    function setAgent(address newAgent) external onlyOwner {
        if (newAgent == address(0)) revert InvalidAddress();
        agent = newAgent;
        emit AgentUpdated(newAgent);
    }

    function executeAgentTx(address destination, uint256 amount)
        external
        onlyAgent
        returns (uint256 txId, bool pending)
    {
        if (vaultPaused) revert VaultPaused();
        if (destination == address(0) || amount == 0) revert InvalidAddress();
        if (strictAllowlist && !allowlist[destination]) revert DestinationNotAllowlisted();

        _rollDay();
        if (dailySpent + amount > dailyLimit) revert ExceedsDailyLimit();
        if (token.balanceOf(address(this)) < amount) revert ExceedsVaultBalance();
        _recordAgentRequest();

        txId = nextTxId++;
        if (amount > perTxCap) {
            pendingTransactions[txId] =
                PendingTx({destination: destination, amount: amount, exists: true});
            emit AgentTxPending(txId, destination, amount);
            return (txId, true);
        }

        dailySpent += amount;
        _transfer(destination, amount);
        emit AgentTxExecuted(txId, destination, amount);
        return (txId, false);
    }

    function resolvePendingTx(uint256 txId, bool approve) external onlyOwner {
        PendingTx memory pending = pendingTransactions[txId];
        if (!pending.exists) revert TransactionNotPending();
        delete pendingTransactions[txId];

        if (!approve) {
            emit PendingTxResolved(txId, false);
            return;
        }
        if (vaultPaused) revert VaultPaused();
        if (strictAllowlist && !allowlist[pending.destination]) {
            revert DestinationNotAllowlisted();
        }

        _rollDay();
        if (dailySpent + pending.amount > dailyLimit) revert ExceedsDailyLimit();
        if (token.balanceOf(address(this)) < pending.amount) revert ExceedsVaultBalance();

        dailySpent += pending.amount;
        _transfer(pending.destination, pending.amount);
        emit AgentTxExecuted(txId, pending.destination, pending.amount);
        emit PendingTxResolved(txId, true);
    }

    function _rollDay() private {
        uint256 today = block.timestamp / 1 days;
        if (today != currentDay) {
            currentDay = today;
            dailySpent = 0;
        }
    }

    function _recordAgentRequest() private {
        uint64 nowTimestamp = uint64(block.timestamp);
        uint64 cutoff = nowTimestamp > WINDOW ? nowTimestamp - uint64(WINDOW) : 0;

        while (
            recentCount > 0
                && recentTimestamps[recentHead] <= cutoff
        ) {
            recentTimestamps[recentHead] = 0;
            recentHead = uint16((uint256(recentHead) + 1) % MAX_VELOCITY_LIMIT);
            recentCount--;
        }

        if (velocityLimit == 0) return;
        if (recentCount >= velocityLimit) revert VelocityExceeded();

        uint16 insertAt = uint16((uint256(recentHead) + recentCount) % MAX_VELOCITY_LIMIT);
        recentTimestamps[insertAt] = nowTimestamp;
        recentCount++;
    }

    function _transfer(address destination, uint256 amount) private {
        if (!token.transfer(destination, amount)) revert TokenTransferFailed();
    }
}
