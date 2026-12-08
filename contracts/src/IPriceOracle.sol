// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Price source for LengoMarket.
/// @dev Every adapter MUST quote USD per one whole token with exactly 8 decimals
/// (1e8 = $1.00), the same unit Chainlink USD feeds use. LengoMarket checks
/// `priceDecimals() == 8` at construction and assumes this unit for both assets.
interface IPriceOracle {
    /// @return The fixed decimals of every price this oracle returns. Must be 8.
    function priceDecimals() external view returns (uint8);

    /// @return price USD per whole token, 8 decimals; 0 if unavailable
    /// @return updatedAt timestamp of the underlying quote; 0 if stale or unavailable
    function getPrice(address asset) external view returns (uint256 price, uint256 updatedAt);
}
