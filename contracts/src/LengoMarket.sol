// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IPriceOracle} from "./IPriceOracle.sol";

/// @title LengoMarket
/// @notice One isolated market: one collateral asset, one debt asset, one aggregate position per wallet.
/// Debt uses shares over a global borrow index (fixed APR, simple per-second accrual folded into the index).
/// Lenders hold supply shares over (idle liquidity + outstanding debt).
/// Mainnet guards: configurable collateral/supply caps and emergency pause that never blocks repay, exit, or liquidation.
contract LengoMarket is ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    uint256 internal constant WAD = 1e18;
    uint256 internal constant RAY = 1e27;
    uint256 internal constant YEAR = 365 days;
    uint256 internal constant VIRTUAL_SHARES = 1e6; // inflation-attack offset
    uint256 internal constant VIRTUAL_ASSETS = 1;
    uint256 internal constant MAX_LIQ_BONUS = 0.20e18; // upper bound on the liquidator bonus

    IERC20 public immutable collateral;
    IERC20 public immutable debtAsset;
    IPriceOracle public immutable oracle;
    uint8 public immutable collDec;
    uint8 public immutable debtDec;

    // risk parameters (WAD)
    uint256 public immutable maxLtv;          // 0.60e18
    uint256 public immutable liqThreshold;    // 0.75e18
    uint256 public immutable liqBonus;        // 0.05e18
    uint256 public immutable closeFactor;     // 0.50e18
    uint256 public immutable aprWad;          // 0.08e18
    uint256 public immutable maxOracleAge;    // seconds

    // global state
    uint256 public borrowIndex = RAY;
    uint256 public lastAccrual;
    uint256 public totalCollateral;
    uint256 public totalDebtShares;
    uint256 public totalSupplyShares;
    uint256 public idle; // debt asset held for lenders/borrowers

    // safety rails (guardian can bound TVL and pause new risk; exits & repayments are always open)
    address public guardian;
    bool public paused;
    uint256 public collateralCap = type(uint256).max;
    uint256 public supplyCap = type(uint256).max;

    struct Position { uint256 collateral; uint256 debtShares; }
    mapping(address => Position) public positions;
    mapping(address => uint256) public supplyShares;

    event Accrued(uint256 borrowIndex, uint256 timestamp);
    event CollateralDeposited(address indexed account, uint256 assets);
    event CollateralWithdrawn(address indexed account, uint256 assets);
    event Borrowed(address indexed account, uint256 assets, uint256 shares);
    event Repaid(address indexed payer, address indexed account, uint256 assets, uint256 shares);
    event Supplied(address indexed account, uint256 assets, uint256 shares);
    event SupplyWithdrawn(address indexed account, uint256 assets, uint256 shares);
    event Liquidated(address indexed liquidator, address indexed borrower, uint256 repaid, uint256 seized);
    event BadDebt(address indexed borrower, uint256 assets);
    event GuardianUpdated(address indexed previousGuardian, address indexed newGuardian);
    event PauseUpdated(bool paused);
    event CapsUpdated(uint256 collateralCap, uint256 supplyCap);

    error ZeroAmount();
    error InsufficientLiquidity();
    error ExceedsMaxLtv();
    error StalePrice();
    error Healthy();
    error InsufficientCollateral();
    error MarketPaused();
    error CapExceeded();
    error NotGuardian();
    error InvalidParams();
    error RescueLimitExceeded();
    error UnsupportedToken();

    struct Params {
        address collateral; address debtAsset; address oracle;
        uint256 maxLtv; uint256 liqThreshold; uint256 liqBonus; uint256 closeFactor; uint256 aprWad; uint256 maxOracleAge;
    }

    constructor(Params memory p) {
        // Risk parameters are immutable, so bound them here (Kann Audits I-04):
        // - LTV below liquidation threshold, threshold below 100%
        // - close factor in (0, 100%], positive oracle age, bonus at most MAX_LIQ_BONUS
        // - liqThreshold * (1 + bonus) < 1, so a partial liquidation near HF = 1 improves health
        if (
            p.maxLtv == 0 || p.maxLtv >= p.liqThreshold || p.liqThreshold >= WAD
                || p.closeFactor == 0 || p.closeFactor > WAD || p.maxOracleAge == 0 || p.liqBonus > MAX_LIQ_BONUS
                || p.liqThreshold.mulDiv(WAD + p.liqBonus, WAD, Math.Rounding.Ceil) >= WAD
        ) revert InvalidParams();
        // Both asset prices must share the 8-decimal USD unit (Kann Audits L-03).
        if (IPriceOracle(p.oracle).priceDecimals() != 8) revert InvalidParams();
        collateral = IERC20(p.collateral);
        debtAsset = IERC20(p.debtAsset);
        oracle = IPriceOracle(p.oracle);
        collDec = IERC20Metadata(p.collateral).decimals();
        debtDec = IERC20Metadata(p.debtAsset).decimals();
        maxLtv = p.maxLtv; liqThreshold = p.liqThreshold; liqBonus = p.liqBonus;
        closeFactor = p.closeFactor; aprWad = p.aprWad; maxOracleAge = p.maxOracleAge;
        lastAccrual = block.timestamp;
        guardian = msg.sender;
    }

    modifier onlyGuardian() {
        if (msg.sender != guardian) revert NotGuardian();
        _;
    }

    function setGuardian(address newGuardian) external onlyGuardian {
        require(newGuardian != address(0), "zero guardian");
        emit GuardianUpdated(guardian, newGuardian);
        guardian = newGuardian;
    }

    function setPaused(bool paused_) external onlyGuardian {
        paused = paused_;
        emit PauseUpdated(paused_);
    }

    function setCaps(uint256 collateralCap_, uint256 supplyCap_) external onlyGuardian {
        collateralCap = collateralCap_;
        supplyCap = supplyCap_;
        emit CapsUpdated(collateralCap_, supplyCap_);
    }

    // ---------------------------------------------------------------- accrual

    function _projectedIndex() internal view returns (uint256) {
        uint256 dt = block.timestamp - lastAccrual;
        if (dt == 0 || totalDebtShares == 0) return borrowIndex;
        return borrowIndex + borrowIndex.mulDiv(aprWad * dt, WAD * YEAR);
    }

    function accrue() public {
        uint256 idx = _projectedIndex();
        if (idx != borrowIndex) { borrowIndex = idx; emit Accrued(idx, block.timestamp); }
        lastAccrual = block.timestamp;
    }

    function totalDebt() public view returns (uint256) {
        return totalDebtShares.mulDiv(_projectedIndex(), RAY, Math.Rounding.Ceil);
    }

    function debtOf(address a) public view returns (uint256) {
        return positions[a].debtShares.mulDiv(_projectedIndex(), RAY, Math.Rounding.Ceil);
    }

    function totalSupplyAssets() public view returns (uint256) {
        return idle + totalDebtShares.mulDiv(_projectedIndex(), RAY);
    }

    // ---------------------------------------------------------------- pricing

    function _price(address asset, bool requireFresh) internal view returns (uint256 p) {
        uint256 at;
        (p, at) = oracle.getPrice(asset);
        if (requireFresh && (p == 0 || block.timestamp - at > maxOracleAge)) revert StalePrice();
    }

    /// @dev USD value with 8 decimals.
    function _collValue(uint256 amt, bool fresh) internal view returns (uint256) {
        return amt.mulDiv(_price(address(collateral), fresh), 10 ** collDec);
    }

    function _debtValue(uint256 amt, bool fresh) internal view returns (uint256) {
        return amt.mulDiv(_price(address(debtAsset), fresh), 10 ** debtDec, Math.Rounding.Ceil);
    }

    /// @return hf health factor in WAD; type(uint256).max when no debt
    function healthFactor(address a) public view returns (uint256) {
        uint256 d = debtOf(a);
        if (d == 0) return type(uint256).max;
        return _collValue(positions[a].collateral, false).mulDiv(liqThreshold, _debtValue(d, false));
    }

    function _checkLtv(address a) internal view {
        uint256 d = debtOf(a);
        if (d == 0) return;
        if (_debtValue(d, true) * WAD > _collValue(positions[a].collateral, true) * maxLtv) revert ExceedsMaxLtv();
    }

    /// @dev Pulls exactly `amount` and reverts if the market receives anything else, so fee-on-transfer
    /// tokens can never be credited for more than arrived (Kann Audits L-04). Rebasing tokens are out of
    /// scope: they are not supported or listed (see AUDIT_SCOPE.md).
    function _pullExact(IERC20 token, address from, uint256 amount) internal {
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(from, address(this), amount);
        if (token.balanceOf(address(this)) - before != amount) revert UnsupportedToken();
    }

    // ---------------------------------------------------------------- borrower

    /// @notice Adds collateral. While the market is paused or the collateral cap is full, a borrower with
    /// outstanding debt may still top up (rescue deposit, Kann Audits L-05), but only up to the amount that
    /// brings the position back to maxLtv: the deposit can restore health but never creates new borrowing room.
    function depositCollateral(uint256 assets) external nonReentrant {
        if (assets == 0) revert ZeroAmount();
        bool overCap = totalCollateral + assets > collateralCap;
        if (paused || overCap) {
            accrue();
            uint256 d = debtOf(msg.sender);
            if (d == 0) {
                if (paused) revert MarketPaused();
                revert CapExceeded();
            }
            uint256 newColl = positions[msg.sender].collateral + assets;
            // after the deposit LTV must still be >= maxLtv (fresh prices required)
            if (_collValue(newColl, true) * maxLtv > _debtValue(d, true) * WAD) revert RescueLimitExceeded();
        }
        positions[msg.sender].collateral += assets;
        totalCollateral += assets;
        _pullExact(collateral, msg.sender, assets);
        emit CollateralDeposited(msg.sender, assets);
    }

    function withdrawCollateral(uint256 assets) external nonReentrant {
        if (assets == 0) revert ZeroAmount();
        accrue();
        Position storage p = positions[msg.sender];
        if (assets > p.collateral) revert InsufficientCollateral();
        p.collateral -= assets;
        totalCollateral -= assets;
        _checkLtv(msg.sender); // debt-free exit skips oracle entirely
        collateral.safeTransfer(msg.sender, assets);
        emit CollateralWithdrawn(msg.sender, assets);
    }

    function borrow(uint256 assets) external nonReentrant {
        if (paused) revert MarketPaused();
        if (assets == 0) revert ZeroAmount();
        accrue();
        if (assets > idle) revert InsufficientLiquidity();
        uint256 shares = assets.mulDiv(RAY, borrowIndex, Math.Rounding.Ceil);
        positions[msg.sender].debtShares += shares;
        totalDebtShares += shares;
        idle -= assets;
        _checkLtv(msg.sender); // fresh price required: a borrow never passes on a stale feed
        debtAsset.safeTransfer(msg.sender, assets);
        emit Borrowed(msg.sender, assets, shares);
    }

    /// @notice Repays up to `maxAssets`, capped at actual debt. Pass type(uint256).max for Repay All (no dust).
    function repay(uint256 maxAssets) external nonReentrant returns (uint256 paid) {
        return _repay(msg.sender, msg.sender, maxAssets);
    }

    function _repay(address payer, address account, uint256 maxAssets) internal returns (uint256 paid) {
        accrue();
        Position storage p = positions[account];
        uint256 debt = p.debtShares.mulDiv(borrowIndex, RAY, Math.Rounding.Ceil);
        if (debt == 0 || maxAssets == 0) revert ZeroAmount();
        uint256 shares;
        if (maxAssets >= debt) { paid = debt; shares = p.debtShares; }
        else { paid = maxAssets; shares = maxAssets.mulDiv(RAY, borrowIndex); }
        p.debtShares -= shares;
        totalDebtShares -= shares;
        idle += paid;
        _pullExact(debtAsset, payer, paid);
        emit Repaid(payer, account, paid, shares);
    }

    // ---------------------------------------------------------------- lender

    function _toShares(uint256 assets, Math.Rounding r) internal view returns (uint256) {
        return assets.mulDiv(totalSupplyShares + VIRTUAL_SHARES, totalSupplyAssets() + VIRTUAL_ASSETS, r);
    }

    function _toAssets(uint256 shares, Math.Rounding r) internal view returns (uint256) {
        return shares.mulDiv(totalSupplyAssets() + VIRTUAL_ASSETS, totalSupplyShares + VIRTUAL_SHARES, r);
    }

    function claimOf(address a) external view returns (uint256) { return _toAssets(supplyShares[a], Math.Rounding.Floor); }

    function supply(uint256 assets) external nonReentrant returns (uint256 shares) {
        if (paused) revert MarketPaused();
        if (assets == 0) revert ZeroAmount();
        accrue();
        if (totalSupplyAssets() + assets > supplyCap) revert CapExceeded();
        shares = _toShares(assets, Math.Rounding.Floor);
        if (shares == 0) revert ZeroAmount();
        supplyShares[msg.sender] += shares;
        totalSupplyShares += shares;
        idle += assets;
        _pullExact(debtAsset, msg.sender, assets);
        emit Supplied(msg.sender, assets, shares);
    }

    function withdrawSupply(uint256 assets) external nonReentrant returns (uint256 shares) {
        if (assets == 0) revert ZeroAmount();
        accrue();
        if (assets > idle) revert InsufficientLiquidity();
        shares = _toShares(assets, Math.Rounding.Ceil);
        supplyShares[msg.sender] -= shares; // reverts on underflow
        totalSupplyShares -= shares;
        idle -= assets;
        debtAsset.safeTransfer(msg.sender, assets);
        emit SupplyWithdrawn(msg.sender, assets, shares);
    }

    // ---------------------------------------------------------------- liquidation

    function liquidate(address borrower, uint256 maxRepayAssets) external nonReentrant returns (uint256 repaid, uint256 seized) {
        accrue();
        if (healthFactor(borrower) >= WAD) revert Healthy();
        Position storage p = positions[borrower];
        uint256 debt = debtOf(borrower);
        uint256 cap = debt.mulDiv(closeFactor, WAD, Math.Rounding.Ceil);
        repaid = Math.min(maxRepayAssets, cap);
        if (repaid == 0) revert ZeroAmount();

        uint256 pc = _price(address(collateral), true);
        uint256 pd = _price(address(debtAsset), true);
        // seize = repaid value * (1 + bonus) / collateral price
        seized = repaid.mulDiv(pd, 10 ** debtDec).mulDiv(WAD + liqBonus, WAD).mulDiv(10 ** collDec, pc);
        if (seized > p.collateral) {
            // collateral exhausted: shrink repay to what the collateral covers
            seized = p.collateral;
            repaid = seized.mulDiv(pc, 10 ** collDec).mulDiv(WAD, WAD + liqBonus).mulDiv(10 ** debtDec, pd, Math.Rounding.Ceil);
            if (repaid > debt) repaid = debt;
        }
        // Dust settlement (Kann Audits L-02): when the remaining collateral is worth less than one unit of
        // the debt asset at fresh prices, `repaid` rounds to zero. The collateral is then seized for nothing
        // and the unrecoverable debt is written off below, instead of reverting and leaving it stuck.
        if (repaid > 0) _repay(msg.sender, borrower, repaid);
        p.collateral -= seized;
        totalCollateral -= seized;
        collateral.safeTransfer(msg.sender, seized);
        emit Liquidated(msg.sender, borrower, repaid, seized);

        // residual bad debt: recognized as a loss to lenders, never hidden
        if (p.collateral == 0 && p.debtShares > 0) {
            uint256 bad = p.debtShares.mulDiv(borrowIndex, RAY, Math.Rounding.Ceil);
            totalDebtShares -= p.debtShares;
            p.debtShares = 0;
            emit BadDebt(borrower, bad);
        }
    }

    // ---------------------------------------------------------------- views for UI

    function getPosition(address a) external view returns (uint256 coll, uint256 debt, uint256 hf, uint256 collValueUsd, uint256 debtValueUsd) {
        coll = positions[a].collateral;
        debt = debtOf(a);
        hf = healthFactor(a);
        collValueUsd = _collValue(coll, false);
        debtValueUsd = debt == 0 ? 0 : _debtValue(debt, false);
    }

    function getMarketState() external view returns (uint256 supplied, uint256 borrowed, uint256 available, uint256 index, uint256 collPrice, uint256 collPriceAt) {
        borrowed = totalDebt();
        available = idle;
        supplied = totalSupplyAssets();
        index = _projectedIndex();
        (collPrice, collPriceAt) = oracle.getPrice(address(collateral));
    }
}
