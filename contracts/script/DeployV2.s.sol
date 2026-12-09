// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {ChainlinkOracle} from "../src/ChainlinkOracle.sol";
import {LengoMarket} from "../src/LengoMarket.sol";

/// @notice Lengo v2 on Robinhood Chain Mainnet (4663): Kann Audits fixes (Kann-Audits/Lengo-Audit#19).
/// Deploys a new ChainlinkOracle plus the same 7 isolated USDG markets as v1, with v1 risk parameters and caps.
/// One change from v1: the WETH market's maxOracleAge is 90,000 s (24h ETH/USD heartbeat, Kann M-01 review).
///
/// Admin after this script:
/// - Oracle: owner is the deployer until the existing 48h TimelockController accepts ownership. This
///   script calls transferOwnership(timelock) and schedules timelock -> oracle.acceptOwnership(). After 48h,
///   run with ACTION=accept to execute it.
/// - Markets: guardian is the deployer EOA (caps and pause only; it cannot touch funds or prices).
///
/// Dry run (no tx sent):
///   forge script script/DeployV2.s.sol --rpc-url https://4663.rpc.thirdweb.com --sender 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681
/// Deploy (signer types the key in the terminal):
///   forge script script/DeployV2.s.sol --rpc-url https://4663.rpc.thirdweb.com --broadcast --interactives 1 --sender 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681
/// Accept ownership, 48h later:
///   ACTION=accept ORACLE_V2=<addr> forge script script/DeployV2.s.sol --rpc-url ... --broadcast --interactives 1 --sender 0x9178...
contract DeployV2 is Script {
    TimelockController public constant TIMELOCK = TimelockController(payable(0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A));
    address public constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address public constant DEFAULT_DEPLOYER = 0x9178B573219C55586BbAf51Ecb24ACfb27BB7681;
    bytes32 public constant SALT = keccak256("lengo:v2:oracle-accept-ownership");

    uint256 constant LIQ_BONUS = 0.05e18;
    uint256 constant CLOSE_FACTOR = 0.50e18;

    struct Spec {
        string key;
        address token;
        address feed;
        uint64 maxAge; // used for both the oracle feed window and the market maxOracleAge
        uint256 maxLtv;
        uint256 liqThreshold;
        uint256 aprWad;
        uint256 collCap;
        uint256 supCap;
    }

    struct Deployment {
        ChainlinkOracle oracle;
        LengoMarket[7] markets;
    }

    function specs() public pure returns (Spec[7] memory s) {
        s[0] = Spec("WETH", 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73, 0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9,
            90_000, 0.60e18, 0.75e18, 0.08e18, 25 ether, 50_000e6);
        s[1] = Spec("cbBTC", 0xCEC185eB182c47d1bA1EFc84e6959e18cd620Be4, 0x0009cD492adf8167f9eEBf1293556A673530a21a,
            90_000, 0.65e18, 0.78e18, 0.075e18, 1e8, 50_000e6);
        s[2] = Spec("WBTC", 0x6bac06600D220Ac5Ac281AD1f504D2Cf0F90F6e6, 0x62107b0d3adA75fc1697fD342d99eed947a3aA5E,
            90_000, 0.65e18, 0.78e18, 0.075e18, 1e8, 50_000e6);
        s[3] = Spec("USDe", 0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34, 0xb9fB4e65744E4178894f7C61CF80E8a48A5f224a,
            7_200, 0.80e18, 0.88e18, 0.065e18, 50_000 ether, 50_000e6);
        s[4] = Spec("NVDA", 0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC, 0x321A36e441DfBadA01Aa6f9884F14a344E133D1F,
            90_000, 0.50e18, 0.65e18, 0.09e18, 300 ether, 50_000e6);
        s[5] = Spec("TSLA", 0x322F0929c4625eD5bAd873c95208D54E1c003b2d, 0x39eDf5ef54150A30d2C4F1b982FbB8f93050BC37,
            90_000, 0.50e18, 0.65e18, 0.09e18, 150 ether, 50_000e6);
        s[6] = Spec("AAPL", 0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9, 0x6B22A786bAa607d76728168703a39Ea9C99f2cD0,
            90_000, 0.55e18, 0.70e18, 0.085e18, 150 ether, 50_000e6);
    }

    function acceptCall(address oracle) public pure returns (bytes memory) {
        return abi.encodeCall(ChainlinkOracle(oracle).acceptOwnership, ());
    }

    function run() external returns (Deployment memory d) {
        require(block.chainid == 4663, "Robinhood Chain Mainnet (4663) only");
        if (keccak256(bytes(vm.envOr("ACTION", string("deploy")))) == keccak256("accept")) {
            accept(vm.envAddress("ORACLE_V2"));
            return d;
        }
        d = deploy();
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) _writeJson(d); // never write simulated addresses
    }

    function deploy() public returns (Deployment memory d) {
        Spec[7] memory s = specs();
        uint256 delay = TIMELOCK.getMinDelay();

        address deployer = vm.envOr("DEPLOYER", DEFAULT_DEPLOYER);
        vm.startBroadcast(deployer);
        require(TIMELOCK.hasRole(TIMELOCK.PROPOSER_ROLE(), deployer), "signer is not a Timelock proposer");

        d.oracle = new ChainlinkOracle(deployer);
        d.oracle.setFixedPeg(USDG, 1e8); // $1.00 Global Dollar, as v1
        for (uint256 i; i < 7; i++) {
            d.oracle.setFeed(s[i].token, s[i].feed, s[i].maxAge);
            d.markets[i] = new LengoMarket(LengoMarket.Params({
                collateral: s[i].token,
                debtAsset: USDG,
                oracle: address(d.oracle),
                maxLtv: s[i].maxLtv,
                liqThreshold: s[i].liqThreshold,
                liqBonus: LIQ_BONUS,
                closeFactor: CLOSE_FACTOR,
                aprWad: s[i].aprWad,
                maxOracleAge: s[i].maxAge
            }));
            d.markets[i].setCaps(s[i].collCap, s[i].supCap);
        }

        // Ownable2Step: hand the oracle to the 48h Timelock and queue its acceptance in the same run.
        d.oracle.transferOwnership(address(TIMELOCK));
        TIMELOCK.schedule(address(d.oracle), 0, acceptCall(address(d.oracle)), bytes32(0), SALT, delay);
        vm.stopBroadcast();

        console2.log("oracle", address(d.oracle));
        for (uint256 i; i < 7; i++) console2.log(s[i].key, address(d.markets[i]));
        console2.log("acceptOwnership executable at", block.timestamp + delay);
    }

    function accept(address oracle) public {
        vm.startBroadcast(vm.envOr("DEPLOYER", DEFAULT_DEPLOYER));
        TIMELOCK.execute(oracle, 0, acceptCall(oracle), bytes32(0), SALT);
        vm.stopBroadcast();
        require(ChainlinkOracle(oracle).owner() == address(TIMELOCK), "owner not timelock");
        console2.log("oracle owner", ChainlinkOracle(oracle).owner());
    }

    function _writeJson(Deployment memory d) internal {
        Spec[7] memory s = specs();
        string memory mk = "v2markets";
        string memory marketsJson;
        for (uint256 i; i < 7; i++) marketsJson = vm.serializeAddress(mk, s[i].key, address(d.markets[i]));
        string memory root = "v2root";
        vm.serializeUint(root, "chainId", block.chainid);
        vm.serializeAddress(root, "oracle", address(d.oracle));
        vm.serializeAddress(root, "debtAsset", USDG);
        vm.serializeAddress(root, "timelock", address(TIMELOCK));
        string memory out = vm.serializeString(root, "markets", marketsJson);
        vm.writeJson(out, "./deployments/4663-v2.json");
    }
}
