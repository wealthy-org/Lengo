"use client";
import { useSyncExternalStore } from "react";
import {
  DEFAULT_NETWORK,
  DEPLOYMENTS,
  getMarketChain,
  getNetworkMode,
  setNetworkMode,
  subscribeMarketChain,
  subscribeNetworkMode,
  type NetworkDeployment,
  type NetworkMode,
} from "./chain";

export function useNetwork(): NetworkDeployment & { setMode: (m: NetworkMode) => void } {
  const mode = useSyncExternalStore(subscribeNetworkMode, getNetworkMode, () => DEFAULT_NETWORK);
  return { ...DEPLOYMENTS[mode], setMode: setNetworkMode };
}

/** Chain of the market on screen, or null when it is the active network's own chain. */
export const useMarketChain = () => useSyncExternalStore(subscribeMarketChain, getMarketChain, () => null);
