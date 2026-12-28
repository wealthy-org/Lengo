// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ChainlinkOracle} from "../../src/ChainlinkOracle.sol";
import {LengoMarket} from "../../src/LengoMarket.sol";

/// @notice cbZEC/USDC lifecycle check, run by scripts/base-zec.mjs through eth_call on a live Base node.
/// cbZEC is a Base-native token (code 0xef), so forge and anvil forks cannot execute it.
/// The runner places this code at an address that already holds cbZEC and USDC. Nothing is broadcast.
contract Feed18 {
    int256 immutable answer;

    constructor(int256 a) {
        answer = a;
    }

    function decimals() external pure returns (uint8) {
        return 18;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, block.timestamp, block.timestamp, 1);
    }
}

contract Borrower {
    LengoMarket immutable m;

    constructor(LengoMarket m_) {
        m = m_;
        m_.collateral().approve(address(m_), type(uint256).max);
        m_.debtAsset().approve(address(m_), type(uint256).max);
    }

    function deposit(uint256 x) external {
        m.depositCollateral(x);
    }

    function borrow(uint256 x) external {
        m.borrow(x);
    }

    function repayAll() external {
        m.repay(type(uint256).max);
    }

    function withdraw(uint256 x) external {
        m.withdrawCollateral(x);
    }
}

contract ZecCycle {
    struct Result {
        uint256 price;
        uint256 borrowed;
        bool overLtvRejected;
        bool overCapRejected;
        uint256 returnedCollateral;
        uint256 debtAfterRepay;
        bool healthyLiquidationRejected;
        uint256 liquidatorRepaid;
        uint256 liquidatorSeized;
        uint256 lenderWithdrew;
    }

    uint256 constant ONE = 1e8;
    uint256 constant POOL = 1_000e6;

    // storage, not locals: the project compiles without via-ir
    IERC20 z;
    IERC20 u;
    ChainlinkOracle o;
    LengoMarket m;
    Borrower b;

    function run(LengoMarket.Params calldata p, address feed, uint256 collCap, uint256 supCap)
        external
        returns (Result memory r)
    {
        z = IERC20(p.collateral);
        u = IERC20(p.debtAsset);
        _deploy(p, feed, collCap, supCap);

        u.approve(address(m), type(uint256).max);
        z.approve(address(m), type(uint256).max);
        m.supply(POOL);
        b = new Borrower(m);
        z.transfer(address(b), ONE);
        u.transfer(address(b), 10e6);

        (bool ok, bytes memory err) = address(m).call(abi.encodeCall(m.depositCollateral, (collCap + 1)));
        r.overCapRejected = !ok && bytes4(err) == LengoMarket.CapExceeded.selector;

        b.deposit(ONE);
        (r.price,) = o.getPrice(p.collateral);
        uint256 max = r.price * p.maxLtv / 1e18 / 100; // 8-dec USD for one token -> 6-dec USDC

        (ok, err) = address(b).call(abi.encodeCall(b.borrow, (max + 1e6)));
        r.overLtvRejected = !ok && bytes4(err) == LengoMarket.ExceedsMaxLtv.selector;

        r.borrowed = u.balanceOf(address(b));
        b.borrow(max - 1e6);
        r.borrowed = u.balanceOf(address(b)) - r.borrowed;
        b.repayAll();
        r.debtAfterRepay = m.debtOf(address(b));
        b.withdraw(ONE);
        r.returnedCollateral = z.balanceOf(address(b));

        b.deposit(ONE);
        b.borrow(max - 1e6);
        (ok, err) = address(m).call(abi.encodeCall(m.liquidate, (address(b), 50e6)));
        r.healthyLiquidationRejected = !ok && bytes4(err) == LengoMarket.Healthy.selector;

        o.setFeed(p.collateral, address(new Feed18(int256(r.price * 1e10 * 70 / 100))), uint64(p.maxOracleAge));
        (r.liquidatorRepaid, r.liquidatorSeized) = m.liquidate(address(b), 50e6);

        r.lenderWithdrew = u.balanceOf(address(this));
        m.withdrawSupply(100e6);
        r.lenderWithdrew = u.balanceOf(address(this)) - r.lenderWithdrew;
    }

    function _deploy(LengoMarket.Params memory p, address feed, uint256 collCap, uint256 supCap) internal {
        o = new ChainlinkOracle(address(this));
        o.setFixedPeg(p.debtAsset, 1e8);
        o.setFeed(p.collateral, feed, uint64(p.maxOracleAge));
        p.oracle = address(o);
        m = new LengoMarket(p);
        m.setCaps(collCap, supCap);
    }
}
