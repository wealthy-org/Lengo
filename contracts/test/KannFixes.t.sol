// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";
import {LengoMarket} from "../src/LengoMarket.sol";
import {MockAggregator, MockERC20} from "./LengoMainnet.t.sol";

/// @dev Chainlink-style feed whose reported decimals can change after configuration.
contract MutableDecimalsFeed {
    uint8 public decimals;
    int256 public answer;
    uint256 public updatedAt;
    constructor(uint8 d, int256 a) { decimals = d; answer = a; updatedAt = block.timestamp; }
    function setDecimals(uint8 d) external { decimals = d; }
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}

contract WrongScaleOracle {
    function priceDecimals() external pure returns (uint8) { return 18; }
    function getPrice(address) external view returns (uint256, uint256) { return (1e18, block.timestamp); }
}

/// @dev Takes a 1% fee on every transfer.
contract FeeOnTransferToken is MockERC20 {
    constructor() MockERC20("Fee Token", "FEE", 18) {}
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xFEE), fee);
            value -= fee;
        }
        super._update(from, to, value);
    }
}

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

    // Kann PR #19 review: WETH market window must cover the feed's 24h heartbeat.
    function _openUnderwater(LengoMarket mk) internal {
        usdg.mint(lender, 100_000e6);
        vm.startPrank(lender); usdg.approve(address(mk), type(uint256).max); mk.supply(100_000e6); vm.stopPrank();
        vm.startPrank(bob); weth.approve(address(mk), type(uint256).max); mk.depositCollateral(1 ether); mk.borrow(1_200e6); vm.stopPrank();
        ethFeed.update(1_500e8, block.timestamp); // HF 0.9375
        vm.warp(block.timestamp + 3 hours);       // no new round, within 24h heartbeat
        vm.prank(liq); usdg.approve(address(mk), type(uint256).max);
    }

    function test_M01_wethWindow2hBlocksLiquidationBetweenRounds() public {
        LengoMarket mk = _market(0.6e18, 0.75e18, 0.05e18, 0.5e18, 7_200);
        _openUnderwater(mk);
        vm.prank(liq); vm.expectRevert(LengoMarket.StalePrice.selector); mk.liquidate(bob, type(uint256).max);
    }

    function test_M01_wethWindow25hLiquidatesBetweenRounds() public {
        LengoMarket mk = _market(0.6e18, 0.75e18, 0.05e18, 0.5e18, 90_000);
        _openUnderwater(mk);
        vm.prank(liq); mk.liquidate(bob, type(uint256).max);
        uint256 debt = mk.debtOf(bob);
        assertLt(debt, 1_200e6, "debt reduced");
    }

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

    // ------------------------------------------------------------ L-03 (#16)

    function test_L03_oracleDeclaresEightDecimals() public view {
        assertEq(oracle.priceDecimals(), 8);
    }

    function test_L03_marketRejectsOracleWithOtherScale() public {
        WrongScaleOracle bad = new WrongScaleOracle();
        vm.expectRevert(LengoMarket.InvalidParams.selector);
        new LengoMarket(LengoMarket.Params({
            collateral: address(weth), debtAsset: address(usdg), oracle: address(bad),
            maxLtv: 0.6e18, liqThreshold: 0.75e18, liqBonus: 0.05e18, closeFactor: 0.5e18, aprWad: 0.08e18, maxOracleAge: MAX_AGE
        }));
    }

    function test_L03_feedDecimalChangeStopsQuoting() public {
        MutableDecimalsFeed f = new MutableDecimalsFeed(18, 2_000e18);
        oracle.setFeed(address(0xF00D), address(f), 7_200);
        (uint256 p, uint256 at) = oracle.getPrice(address(0xF00D));
        assertEq(p, 2_000e8); assertEq(at, block.timestamp);
        f.setDecimals(8); // proxy now reports a different precision than cached
        (p, at) = oracle.getPrice(address(0xF00D));
        assertEq(p, 0); assertEq(at, 0);
    }

    // ------------------------------------------------------------ L-05 (#13)

    function _openLoan() internal {
        vm.startPrank(bob); m.depositCollateral(1 ether); m.borrow(1_000e6); vm.stopPrank(); // LTV 50%
    }

    function test_L05_borrowerCanTopUpWhilePaused() public {
        _openLoan();
        ethFeed.update(1_500e8, block.timestamp); // LTV 66.7%, above maxLtv 60%
        m.setPaused(true);
        // 1,000 / 0.6 = $1,666.67 of collateral restores maxLtv: 1.1111 WETH at $1,500
        vm.prank(bob); m.depositCollateral(0.1 ether);
        (uint256 coll,,,,) = m.getPosition(bob);
        assertEq(coll, 1.1 ether);
    }

    function test_L05_rescueCannotCreateBorrowRoom() public {
        _openLoan();
        ethFeed.update(1_500e8, block.timestamp);
        m.setPaused(true);
        vm.prank(bob); vm.expectRevert(LengoMarket.RescueLimitExceeded.selector); m.depositCollateral(0.2 ether);
    }

    function test_L05_capFullStillAllowsBoundedTopUp() public {
        _openLoan();
        m.setCaps(1 ether, type(uint256).max); // cap now full
        ethFeed.update(1_500e8, block.timestamp);
        vm.prank(bob); m.depositCollateral(0.1 ether);
        assertEq(m.totalCollateral(), 1.1 ether);
    }

    function test_L05_newDepositorsStillBlocked() public {
        m.setPaused(true);
        address eve = address(0xE7E);
        weth.mint(eve, 1 ether);
        vm.startPrank(eve); weth.approve(address(m), type(uint256).max);
        vm.expectRevert(LengoMarket.MarketPaused.selector); m.depositCollateral(1 ether);
        vm.stopPrank();
        m.setPaused(false);
        m.setCaps(0, type(uint256).max);
        vm.prank(eve); vm.expectRevert(LengoMarket.CapExceeded.selector); m.depositCollateral(1 ether);
    }

    // ------------------------------------------------------------ L-02 (#15)

    function test_L02_dustCollateralStillSettlesBadDebt() public {
        _openLoan(); // 1 WETH, 1,000 USDG debt
        // collateral becomes worth less than one micro-USDG: the covered repay amount rounds to zero
        ethFeed.update(1, block.timestamp);
        uint256 liqUsdgBefore = usdg.balanceOf(liq);
        vm.prank(liq);
        (uint256 repaid, uint256 seized) = m.liquidate(bob, type(uint256).max);
        assertEq(repaid, 0);
        assertEq(seized, 1 ether);
        assertEq(usdg.balanceOf(liq), liqUsdgBefore, "liquidator pays nothing for dust");
        (uint256 coll, uint256 debt,,,) = m.getPosition(bob);
        assertEq(coll, 0);
        assertEq(debt, 0, "unrecoverable debt written off");
        assertEq(m.totalDebtShares(), 0);
    }

    function test_L02_dustPathNeedsFreshPrice() public {
        _openLoan();
        ethFeed.update(1, block.timestamp - (MAX_AGE + 1));
        vm.prank(liq); vm.expectRevert(LengoMarket.StalePrice.selector); m.liquidate(bob, type(uint256).max);
    }

    // ------------------------------------------------------------ L-04 (#17)

    function test_L04_feeOnTransferCollateralRejected() public {
        FeeOnTransferToken fee = new FeeOnTransferToken();
        oracle.setFeed(address(fee), address(ethFeed), 90_000);
        LengoMarket fm = new LengoMarket(LengoMarket.Params({
            collateral: address(fee), debtAsset: address(usdg), oracle: address(oracle),
            maxLtv: 0.6e18, liqThreshold: 0.75e18, liqBonus: 0.05e18, closeFactor: 0.5e18, aprWad: 0.08e18, maxOracleAge: MAX_AGE
        }));
        fee.mint(bob, 1 ether);
        vm.startPrank(bob);
        fee.approve(address(fm), type(uint256).max);
        vm.expectRevert(LengoMarket.UnsupportedToken.selector);
        fm.depositCollateral(1 ether);
        vm.stopPrank();
    }

    function test_L04_standardTokensUnaffected() public {
        _openLoan();
        vm.prank(bob); m.repay(type(uint256).max);
        assertEq(m.debtOf(bob), 0);
    }
}
