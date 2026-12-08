// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";
import {TimelockUsdeStaleness} from "../script/TimelockUsdeStaleness.s.sol";

interface IMarket { function maxOracleAge() external view returns (uint256); }

/// @notice Fork test of the M-01 interim mitigation against live Robinhood Chain mainnet state.
/// Skipped unless RH_MAINNET_RPC is set, e.g. RH_MAINNET_RPC=https://4663.rpc.thirdweb.com forge test --match-contract TimelockUsdeStalenessFork
contract TimelockUsdeStalenessFork is Test {
    TimelockController constant TIMELOCK = TimelockController(payable(0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A));
    ChainlinkOracle constant ORACLE = ChainlinkOracle(0xAc892397986B84ff42894739F05fE884D1D4c6da);
    address constant USDE = 0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34;
    address constant USDE_MARKET = 0x781435104117c5583c6D175784007Ca171d47f30;
    address constant SIGNER = 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681;

    bool live;
    TimelockUsdeStaleness s;

    function setUp() public {
        string memory rpc = vm.envOr("RH_MAINNET_RPC", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);
        live = true;
        s = new TimelockUsdeStaleness();
    }

    function test_scheduleWaitExecute() public {
        if (!live) return;
        assertEq(IMarket(USDE_MARKET).maxOracleAge(), 7_200);
        (,, uint64 before,) = ORACLE.feeds(USDE);
        assertEq(before, 90_000);
        // before: adapter hides the quote age
        (, uint256 atBefore) = ORACLE.getPrice(USDE);
        assertEq(atBefore, block.timestamp);

        bytes memory data = s.call();
        bytes32 salt = keccak256("lengo:kann-M-01:usde-maxStaleness-7200");
        uint256 delay = TIMELOCK.getMinDelay();
        vm.prank(SIGNER);
        TIMELOCK.schedule(address(ORACLE), 0, data, bytes32(0), salt, delay);

        vm.prank(SIGNER);
        vm.expectRevert(); // 48h not elapsed
        TIMELOCK.execute(address(ORACLE), 0, data, bytes32(0), salt);

        // pretend the feed keeps updating: pin a fresh round timestamp via the 48h warp + mocked round
        vm.warp(block.timestamp + 48 hours);
        (uint80 r, int256 a,,, uint80 ar) = _round();
        vm.mockCall(0xb9fB4e65744E4178894f7C61CF80E8a48A5f224a, abi.encodeWithSignature("latestRoundData()"),
            abi.encode(r, a, block.timestamp - 600, block.timestamp - 600, ar));
        vm.prank(SIGNER);
        TIMELOCK.execute(address(ORACLE), 0, data, bytes32(0), salt);

        (,, uint64 afterS,) = ORACLE.feeds(USDE);
        assertEq(afterS, 7_200);
        (, uint256 atAfter) = ORACLE.getPrice(USDE);
        assertEq(atAfter, block.timestamp - 600, "real round age now visible to the market");
    }

    function _round() internal view returns (uint80, int256, uint256, uint256, uint80) {
        (bool ok, bytes memory ret) = address(0xb9fB4e65744E4178894f7C61CF80E8a48A5f224a).staticcall(abi.encodeWithSignature("latestRoundData()"));
        require(ok);
        return abi.decode(ret, (uint80, int256, uint256, uint256, uint80));
    }
}
