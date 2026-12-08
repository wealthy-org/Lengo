// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";
import {LengoMarket} from "../src/LengoMarket.sol";
import {MockAggregator, MockERC20} from "./LengoMainnet.t.sol";

/// @notice Regression tests for the Kann Audits findings (Kann-Audits/Lengo-Audit, baseline b41ee4c).
contract KannFixesTest is Test {
    MockERC20 weth;
    MockERC20 usdg;
    MockAggregator ethFeed;
    ChainlinkOracle oracle;
    LengoMarket m;

    address lender = address(0x1E);
    address bob = address(0xB0B);
    address liq = address(0x11C);

    uint256 constant MAX_AGE = 7_200;

    function setUp() public {
        vm.warp(1_000_000);
        weth = new MockERC20("Wrapped Ether", "WETH", 18);
        usdg = new MockERC20("Global Dollar", "USDG", 6);
        ethFeed = new MockAggregator(8, 2_000e8);
        oracle = new ChainlinkOracle(address(this));
        // adapter window is wider than the market window, as in the deployed USDe / WETH config
        oracle.setFeed(address(weth), address(ethFeed), 90_000);
        oracle.setFixedPeg(address(usdg), 1e8);
        m = _market(0.6e18, 0.75e18, 0.05e18, 0.5e18, MAX_AGE);

        usdg.mint(lender, 100_000e6);
        vm.startPrank(lender); usdg.approve(address(m), type(uint256).max); m.supply(100_000e6); vm.stopPrank();
        weth.mint(bob, 10 ether);
        usdg.mint(bob, 10_000e6);
        vm.startPrank(bob); weth.approve(address(m), type(uint256).max); usdg.approve(address(m), type(uint256).max); vm.stopPrank();
        usdg.mint(liq, 100_000e6);
        vm.prank(liq); usdg.approve(address(m), type(uint256).max);
    }

    function _market(uint256 ltv, uint256 lt, uint256 bonus, uint256 cf, uint256 age) internal returns (LengoMarket) {
        return new LengoMarket(LengoMarket.Params({
            collateral: address(weth), debtAsset: address(usdg), oracle: address(oracle),
            maxLtv: ltv, liqThreshold: lt, liqBonus: bonus, closeFactor: cf, aprWad: 0.08e18, maxOracleAge: age
        }));
    }

    // ------------------------------------------------------------ M-01 (#7)

    function test_M01_oracleReturnsRoundTimestamp() public {
        uint256 roundAt = block.timestamp - 5_000;
        ethFeed.update(2_000e8, roundAt);
        (, uint256 at) = oracle.getPrice(address(weth));
        assertEq(at, roundAt, "adapter must not substitute block.timestamp");
    }

    function test_M01_marketEnforcesItsOwnMaxAge() public {
        vm.prank(bob); m.depositCollateral(1 ether);
        // round is older than the market's 2h window but inside the adapter's 25h window
        ethFeed.update(2_000e8, block.timestamp - (MAX_AGE + 1));
        vm.prank(bob); vm.expectRevert(LengoMarket.StalePrice.selector); m.borrow(100e6);
        // a fresh round unblocks borrowing
        ethFeed.update(2_000e8, block.timestamp);
        vm.prank(bob); m.borrow(100e6);
    }

    // ------------------------------------------------------------ I-04 (#18)

    function test_I04_rejectsOutOfRangeParams() public {
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.6e18, 0.75e18, 0.05e18, 0, MAX_AGE);          // close factor 0
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.6e18, 0.75e18, 0.05e18, 1e18 + 1, MAX_AGE);   // close factor > 100%
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.6e18, 0.75e18, 0.05e18, 0.5e18, 0);           // oracle age 0
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.6e18, 0.75e18, 0.21e18, 0.5e18, MAX_AGE);     // bonus > 20%
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.9e18, 0.96e18, 0.05e18, 0.5e18, MAX_AGE);     // LT * 1.05 >= 1
        vm.expectRevert(LengoMarket.InvalidParams.selector); _market(0.75e18, 0.75e18, 0.05e18, 0.5e18, MAX_AGE);    // LTV == LT
    }

    function test_I04_acceptsEveryDeployedMainnetConfig() public {
        _market(0.60e18, 0.75e18, 0.05e18, 0.5e18, 7_200);  // WETH
        _market(0.65e18, 0.78e18, 0.05e18, 0.5e18, 90_000); // cbBTC / WBTC
        _market(0.80e18, 0.88e18, 0.05e18, 0.5e18, 7_200);  // USDe
        _market(0.50e18, 0.65e18, 0.05e18, 0.5e18, 90_000); // NVDA / TSLA
        _market(0.55e18, 0.70e18, 0.05e18, 0.5e18, 90_000); // AAPL
    }
}
