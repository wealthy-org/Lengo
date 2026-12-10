// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";

/// @notice Interim mainnet mitigation for Kann Audits M-01 (#7) on the deployed, immutable contracts.
///
/// The deployed ChainlinkOracle reports block.timestamp when a feed's maxStaleness exceeds 7,200 s, so the
/// USDe/USDG market (maxOracleAge 7,200 s) cannot see how old a USDe quote is. Setting the USDe feed's
/// maxStaleness to 7,200 s makes the adapter return the real Chainlink round timestamp again, and the market's
/// 2-hour freshness check applies. Chainlink's USDe/USD heartbeat is 3,600 s, so 7,200 s leaves one missed
/// heartbeat of buffer. WETH is not changed: its ETH/USD feed has a 24 h heartbeat and the WETH market's
/// 7,200 s maxOracleAge would block it; WETH waits for the v2 redeploy.
///
/// The oracle is owned by a 48 h TimelockController, so this is two transactions from a proposer/executor:
///   ACTION=schedule  -> TimelockController.schedule(...)   (anyone watching can see it for 48 h)
///   ACTION=execute   -> TimelockController.execute(...)    (only after the 48 h delay has passed)
///
/// Dry run (no key, no broadcast):
///   ACTION=schedule forge script script/TimelockUsdeStaleness.s.sol --rpc-url rh_mainnet --sender 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681
/// Real run: add --broadcast and sign with --private-key / --ledger / --account for that same signer.
contract TimelockUsdeStaleness is Script {
    TimelockController constant TIMELOCK = TimelockController(payable(0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A));
    ChainlinkOracle constant ORACLE = ChainlinkOracle(0xAc892397986B84ff42894739F05fE884D1D4c6da);
    address constant USDE = 0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34;
    address constant USDE_USD_FEED = 0xb9fB4e65744E4178894f7C61CF80E8a48A5f224a;
    uint64 constant NEW_MAX_STALENESS = 7_200;
    bytes32 constant SALT = keccak256("lengo:kann-M-01:usde-maxStaleness-7200");

    function call() public pure returns (bytes memory) {
        return abi.encodeCall(ChainlinkOracle.setFeed, (USDE, USDE_USD_FEED, NEW_MAX_STALENESS));
    }

    function operationId() public pure returns (bytes32) {
        return keccak256(abi.encode(address(ORACLE), uint256(0), call(), bytes32(0), SALT));
    }

    function run() external {
        require(block.chainid == 4663, "Robinhood Chain Mainnet (4663) only");
        string memory action = vm.envString("ACTION");
        bytes32 id = operationId();
        require(id == TIMELOCK.hashOperation(address(ORACLE), 0, call(), bytes32(0), SALT), "operation id mismatch");

        (, , uint64 before,) = ORACLE.feeds(USDE);
        console2.log("USDe feed          ", USDE_USD_FEED);
        console2.log("current maxStaleness", before);
        console2.log("target  maxStaleness", NEW_MAX_STALENESS);
        console2.log("operation id");
        console2.logBytes32(id);

        if (keccak256(bytes(action)) == keccak256("schedule")) {
            require(!TIMELOCK.isOperation(id), "already scheduled");
            uint256 delay = TIMELOCK.getMinDelay();
            vm.startBroadcast();
            TIMELOCK.schedule(address(ORACLE), 0, call(), bytes32(0), SALT, delay);
            vm.stopBroadcast();
            console2.log("scheduled; executable at", TIMELOCK.getTimestamp(id));
        } else if (keccak256(bytes(action)) == keccak256("execute")) {
            require(TIMELOCK.isOperationReady(id), "not ready: not scheduled, delay not passed, or already done");
            vm.startBroadcast();
            TIMELOCK.execute(address(ORACLE), 0, call(), bytes32(0), SALT);
            vm.stopBroadcast();
            (,, uint64 afterStaleness,) = ORACLE.feeds(USDE);
            require(afterStaleness == NEW_MAX_STALENESS, "maxStaleness not updated");
            (, uint256 at) = ORACLE.getPrice(USDE);
            console2.log("done; USDe getPrice updatedAt", at);
        } else {
            revert("ACTION must be schedule or execute");
        }
    }
}
