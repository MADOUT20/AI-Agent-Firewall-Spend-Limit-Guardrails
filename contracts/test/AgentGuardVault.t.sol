// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AgentGuardVault} from "../src/AgentGuardVault.sol";

interface Vm {
    function prank(address sender) external;
    function warp(uint256 timestamp) external;
    function expectRevert(bytes4 selector) external;
}

contract MockUSDC {
    mapping(address => uint256) public balanceOf;

    function mint(address account, uint256 amount) external {
        balanceOf[account] += amount;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "insufficient token balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract AgentGuardVaultTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address private constant AGENT = address(0xA6E17);
    address private constant MERCHANT = address(0xBEEF);
    uint256 private constant UNIT = 1e6;

    MockUSDC private token;
    AgentGuardVault private vault;

    function setUp() public {
        token = new MockUSDC();
        vault = new AgentGuardVault(address(token), AGENT, 50 * UNIT, 150 * UNIT, 3);
        token.mint(address(vault), 2_450 * UNIT);
        vault.setAllowlist(MERCHANT, true);
        vm.warp(1_700_000_000);
    }

    function testAllowedPaymentTransfersAndCountsDailySpend() public {
        vm.prank(AGENT);
        (uint256 txId, bool pending) = vault.executeAgentTx(MERCHANT, 18 * UNIT);

        require(txId == 1, "wrong transaction id");
        require(!pending, "small payment must be immediate");
        require(token.balanceOf(MERCHANT) == 18 * UNIT, "merchant was not paid");
        require(vault.dailySpent() == 18 * UNIT, "daily spend was not updated");
    }

    function testOverCapPaymentRequiresOwnerApproval() public {
        vm.prank(AGENT);
        (uint256 txId, bool pending) = vault.executeAgentTx(MERCHANT, 85 * UNIT);
        require(pending, "over-cap payment must be pending");
        require(token.balanceOf(MERCHANT) == 0, "pending payment transferred early");

        vault.resolvePendingTx(txId, true);
        require(token.balanceOf(MERCHANT) == 85 * UNIT, "approved payment was not transferred");
        require(vault.dailySpent() == 85 * UNIT, "approved spend was not counted");
    }

    function testDecliningPendingPaymentDoesNotTransfer() public {
        vm.prank(AGENT);
        (uint256 txId,) = vault.executeAgentTx(MERCHANT, 85 * UNIT);

        vault.resolvePendingTx(txId, false);

        require(token.balanceOf(MERCHANT) == 0, "declined payment was transferred");
        require(vault.dailySpent() == 0, "declined payment counted as spend");
    }

    function testDailyCapRejectsFurtherPayments() public {
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, 50 * UNIT);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, 50 * UNIT);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, 50 * UNIT);

        vm.expectRevert(AgentGuardVault.ExceedsDailyLimit.selector);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, 1);
    }

    function testVelocityLimitBlocksFourthRequestInWindow() public {
        for (uint256 i; i < 3; i++) {
            vm.prank(AGENT);
            vault.executeAgentTx(MERCHANT, UNIT);
        }

        vm.expectRevert(AgentGuardVault.VelocityExceeded.selector);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, UNIT);
    }

    function testVelocityWindowExpiresAfterOneMinute() public {
        for (uint256 i; i < 3; i++) {
            vm.prank(AGENT);
            vault.executeAgentTx(MERCHANT, UNIT);
        }
        vm.warp(block.timestamp + 61);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, UNIT);

        require(vault.recentBurstCount() == 1, "expired requests were not pruned");
    }

    function testPauseAndAllowlistAreEnforced() public {
        vault.setPaused(true);
        vm.expectRevert(AgentGuardVault.VaultPaused.selector);
        vm.prank(AGENT);
        vault.executeAgentTx(MERCHANT, UNIT);

        vault.setPaused(false);
        vm.expectRevert(AgentGuardVault.DestinationNotAllowlisted.selector);
        vm.prank(AGENT);
        vault.executeAgentTx(address(0xCAFE), UNIT);
    }
}
