// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";

/// @notice Remediates HEY Research Lab findings L-2 (WETH/USDe 24h heartbeat alignment) and M-1 (48h TimelockController ownership of ChainlinkOracle)
/// on Robinhood Chain Mainnet (4663) without redeploying any LengoMarket or ChainlinkOracle contracts.
contract RemediateHeyReview is Script {
    address constant ORACLE = 0xAc892397986B84ff42894739F05fE884D1D4c6da;
    address constant WETH = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address constant ETH_USD_FEED = 0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9;
    address constant USDE = 0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34;
    address constant USDE_USD_FEED = 0xb9fB4e65744E4178894f7C61CF80E8a48A5f224a;

    address constant SIGNER_1 = 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681;
    address constant SIGNER_2 = 0xb91E596EF3E1855df77bC34b2d094eF8704bB5AE;
    uint256 constant TIMELOCK_DELAY = 172_800; // 48 hours

    function run() external {
        require(block.chainid == 4663, "Robinhood Chain Mainnet (4663) only");
        uint256 pk = vm.envUint("PRIVATE_KEY");
        ChainlinkOracle oracle = ChainlinkOracle(ORACLE);

        address[] memory proposers = new address[](2);
        proposers[0] = SIGNER_1;
        proposers[1] = SIGNER_2;

        address[] memory executors = new address[](2);
        executors[0] = SIGNER_1;
        executors[1] = SIGNER_2;

        vm.startBroadcast(pk);

        // 1. L-2 Fix: Align WETH & USDe maxStaleness with Chainlink 24h heartbeat + 1h buffer (90,000s)
        oracle.setFeed(WETH, ETH_USD_FEED, 90_000);
        oracle.setFeed(USDE, USDE_USD_FEED, 90_000);

        // 2. M-1 Fix: Deploy OpenZeppelin TimelockController (bootstrapped with 0s delay to accept Ownable2Step & lock 48h delay atomically)
        TimelockController timelock = new TimelockController(0, proposers, executors, address(0));

        // 3. Initiate Ownable2Step transfer of ChainlinkOracle to TimelockController
        oracle.transferOwnership(address(timelock));

        // 4. Schedule & execute batch on TimelockController:
        //    (a) oracle.acceptOwnership()
        //    (b) timelock.updateDelay(172800) -> 48 hours
        address[] memory targets = new address[](2);
        targets[0] = address(oracle);
        targets[1] = address(timelock);

        uint256[] memory values = new uint256[](2);
        values[0] = 0;
        values[1] = 0;

        bytes[] memory payloads = new bytes[](2);
        payloads[0] = abi.encodeWithSelector(oracle.acceptOwnership.selector);
        payloads[1] = abi.encodeWithSelector(timelock.updateDelay.selector, TIMELOCK_DELAY);

        bytes32 salt = keccak256("LENGO_M1_TIMELOCK_HANDOFF_V1");
        timelock.scheduleBatch(targets, values, payloads, bytes32(0), salt, 0);
        timelock.executeBatch(targets, values, payloads, bytes32(0), salt);

        vm.stopBroadcast();

        require(oracle.owner() == address(timelock), "Oracle owner mismatch");
        require(timelock.getMinDelay() == TIMELOCK_DELAY, "Timelock delay mismatch");

        console2.log("TimelockController deployed:", address(timelock));
        console2.log("ChainlinkOracle new owner():", oracle.owner());
        console2.log("TimelockController minDelay:", timelock.getMinDelay());
    }
}
