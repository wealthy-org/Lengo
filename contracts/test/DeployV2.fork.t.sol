// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {ChainlinkOracle, AggregatorV3Interface} from "../src/ChainlinkOracle.sol";
import {LengoMarket} from "../src/LengoMarket.sol";
import {DeployV2} from "../script/DeployV2.s.sol";

/// @notice Dry run of the v2 deployment against live Robinhood Chain mainnet state.
/// Skipped unless RH_MAINNET_RPC is set:
///   RH_MAINNET_RPC=https://4663.rpc.thirdweb.com forge test --match-contract DeployV2Fork -vv
contract DeployV2Fork is Test {
    ChainlinkOracle constant V1_ORACLE = ChainlinkOracle(0xAc892397986B84ff42894739F05fE884D1D4c6da);
    address constant SIGNER = 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681;

    bool live;
    DeployV2 s;
    DeployV2.Deployment d;

    function _v1(uint256 i) internal pure returns (LengoMarket) {
        address[7] memory v1 = [
            0x8f1CDFEa078D84d0a2f974c658f71CF4B54c5900, // WETH
            0x75ae697448233142Ca295262b25B55e65856352E, // cbBTC
            0xC11B5cEd0A906aF856937ea64aBEeEfF04ACfAd3, // WBTC
            0x781435104117c5583c6D175784007Ca171d47f30, // USDe
            0x7D81A78F6a52264E0064764b2b1250385E5e193A, // NVDA
            0xa4CaCae0e5221d6B5a2B1630f7F6f36e6b9eF99a, // TSLA
            0xDF97819e82A634ff82689c282067b74D574467A3  // AAPL
        ];
        return LengoMarket(v1[i]);
    }

    function setUp() public {
        string memory rpc = vm.envOr("RH_MAINNET_RPC", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);
        live = true;
        s = new DeployV2();
        d = s.deploy();
    }

    function test_paramsMatchV1ExceptWethOracleAge() public {
        if (!live) return;
        DeployV2.Spec[7] memory sp = s.specs();
        for (uint256 i; i < 7; i++) {
            LengoMarket v1 = _v1(i);
            LengoMarket v2 = d.markets[i];
            assertEq(address(v2.collateral()), address(v1.collateral()), sp[i].key);
            assertEq(address(v2.debtAsset()), address(v1.debtAsset()), sp[i].key);
            assertEq(v2.maxLtv(), v1.maxLtv(), sp[i].key);
            assertEq(v2.liqThreshold(), v1.liqThreshold(), sp[i].key);
            assertEq(v2.liqBonus(), v1.liqBonus(), sp[i].key);
            assertEq(v2.closeFactor(), v1.closeFactor(), sp[i].key);
            assertEq(v2.aprWad(), v1.aprWad(), sp[i].key);
            assertEq(v2.collateralCap(), v1.collateralCap(), sp[i].key);
            assertEq(v2.supplyCap(), v1.supplyCap(), sp[i].key);
            assertEq(v2.guardian(), SIGNER, sp[i].key);
            assertEq(address(v2.oracle()), address(d.oracle), sp[i].key);
            if (i == 0) assertEq(v2.maxOracleAge(), 90_000, "WETH: 24h heartbeat (Kann)");
            else assertEq(v2.maxOracleAge(), v1.maxOracleAge(), sp[i].key);
            // same Chainlink feed as v1
            (AggregatorV3Interface f1,,,) = V1_ORACLE.feeds(sp[i].token);
            (AggregatorV3Interface f2,,,) = d.oracle.feeds(sp[i].token);
            assertEq(address(f2), address(f1), sp[i].key);
            assertEq(address(f2), sp[i].feed, sp[i].key);
        }
    }

    function test_allPricesFreshNow() public {
        if (!live) return;
        DeployV2.Spec[7] memory sp = s.specs();
        for (uint256 i; i < 7; i++) {
            (uint256 p, uint256 at) = d.oracle.getPrice(sp[i].token);
            assertGt(p, 0, sp[i].key);
            assertLe(block.timestamp - at, d.markets[i].maxOracleAge(), sp[i].key);
        }
        (uint256 usdg,) = d.oracle.getPrice(s.USDG());
        assertEq(usdg, 1e8);
    }

    function test_wethSupplyBorrowRepay() public {
        if (!live) return;
        LengoMarket m = d.markets[0];
        IERC20 usdg = IERC20(s.USDG());
        IERC20 weth = IERC20(address(m.collateral()));
        address lender = makeAddr("lender");
        address bob = makeAddr("bob");
        deal(address(usdg), lender, 10_000e6);
        deal(address(weth), bob, 1 ether);
        deal(address(usdg), bob, 1_000e6);

        vm.startPrank(lender); usdg.approve(address(m), type(uint256).max); m.supply(10_000e6); vm.stopPrank();
        vm.startPrank(bob);
        weth.approve(address(m), type(uint256).max);
        usdg.approve(address(m), type(uint256).max);
        m.depositCollateral(1 ether);
        m.borrow(100e6);
        assertEq(m.debtOf(bob), 100e6);
        m.repay(type(uint256).max);
        assertEq(m.debtOf(bob), 0);
        m.withdrawCollateral(1 ether);
        vm.stopPrank();
        assertEq(weth.balanceOf(bob), 1 ether);
    }

    function test_oracleOwnershipGoesToTimelockAfter48h() public {
        if (!live) return;
        TimelockController tl = s.TIMELOCK();
        assertEq(d.oracle.owner(), SIGNER);
        assertEq(d.oracle.pendingOwner(), address(tl));
        bytes32 id = tl.hashOperation(address(d.oracle), 0, s.acceptCall(address(d.oracle)), bytes32(0), s.SALT());
        assertTrue(tl.isOperationPending(id));
        assertFalse(tl.isOperationReady(id));

        bytes memory call = s.acceptCall(address(d.oracle));
        bytes32 salt = s.SALT();
        vm.prank(SIGNER);
        vm.expectRevert(); // not ready before 48h
        tl.execute(address(d.oracle), 0, call, bytes32(0), salt);

        vm.warp(block.timestamp + tl.getMinDelay());
        s.accept(address(d.oracle));
        assertEq(d.oracle.owner(), address(tl));
        address usdgAddr = s.USDG();
        vm.prank(SIGNER); // the deployer EOA has no admin power left over the oracle
        vm.expectRevert();
        d.oracle.setFixedPeg(usdgAddr, 2e8);
    }
}
