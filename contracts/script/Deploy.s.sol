// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AgentGuardVault} from "../src/AgentGuardVault.sol";

interface Vm {
    function envAddress(string calldata name) external returns (address);
    function envUint(string calldata name) external returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

contract Deploy {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    event VaultDeployed(address indexed vault);

    function run() external returns (AgentGuardVault vault) {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address token = vm.envAddress("TOKEN_ADDRESS");
        address agent = vm.envAddress("AGENT_ADDRESS");
        uint256 perTxCap = vm.envUint("PER_TX_CAP");
        uint256 dailyLimit = vm.envUint("DAILY_LIMIT");
        uint256 configuredVelocity = vm.envUint("VELOCITY_LIMIT");
        require(configuredVelocity <= 1000, "velocity limit exceeds maximum");
        uint16 velocityLimit = uint16(configuredVelocity);

        vm.startBroadcast(deployerKey);
        vault = new AgentGuardVault(token, agent, perTxCap, dailyLimit, velocityLimit);
        vm.stopBroadcast();
        emit VaultDeployed(address(vault));
    }
}
