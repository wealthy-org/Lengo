import type { Mark, WeekendEvent } from "./weekend";

export const markMoveThreshold = 0.03;
export const fridayMoveThresholdPct = 5;
type DeliveryState = {
  since?: number;
  seen?: string[];
  hold?: string;
  price?: number;
  through?: string;
  low?: boolean;
  far?: boolean;
};

export function weekendNotices(
  previous: DeliveryState,
  events: WeekendEvent[],
  symbol: string,
  mark: Mark | null,
  fridayDelta: number | null,
  hf: number | null,
  threshold: number,
  debt: number,
  currentHf: number,
  reopenLabel: string | null,
  now: number,
) {
  const state = { ...previous };
  state.since ??= now;
  const seen = new Set(state.seen || []);
  const messages: string[] = [];
  for (const e of events) {
    if (e.symbol !== symbol || Date.parse(e.at) < state.since || seen.has(e.id))
      continue;
    seen.add(e.id);
    if (e.type === "halt") messages.push("Trading halted.");
    if (e.type === "reopen")
      messages.push(
        "Market reopened." +
          (debt > 0 ? " Current HF " + currentHf.toFixed(2) + "." : ""),
      );
    if (e.type === "close")
      messages.push(
        "Session closed." +
          (reopenLabel ? " Scheduled reopen " + reopenLabel + "." : ""),
      );
  }
  if (mark) {
    const sameHold = state.hold === mark.holdStart;
    const moved =
      sameHold &&
      state.price &&
      state.through !== mark.through &&
      Math.abs(mark.price / state.price - 1) >= markMoveThreshold;
    const far =
      fridayDelta !== null && Math.abs(fridayDelta) >= fridayMoveThresholdPct;
    if (moved || (far && !(sameHold && state.far)))
      messages.push("Sharp Weekend Mark move.");
    const low = hf !== null && hf < threshold;
    if (low && !(sameHold && state.low))
      messages.push(
        "Estimated HF " +
          hf.toFixed(2) +
          " is below " +
          threshold.toFixed(2) +
          ".",
      );
    Object.assign(state, {
      hold: mark.holdStart,
      through: mark.through,
      price: mark.price,
      low,
      far,
    });
  }
  state.seen = Array.from(seen).slice(-300);
  return { state, messages };
}
