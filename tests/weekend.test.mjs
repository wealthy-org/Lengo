import assert from "node:assert/strict";
import test from "node:test";
import {
  stockSession,
  estimatedHf,
  isWeekendEvent,
  localTime,
} from "../src/lib/weekend.ts";

const now = Date.parse("2026-12-12T08:00:00Z");
const start = "2026-12-12T01:00:00Z";
const end = "2026-12-14T01:00:00Z";
const answer = {
  ok: true,
  token: "0xabc",
  verdict: "weekend",
  rowAt: new Date(now - 30000).toISOString(),
  ageSec: 30,
};
const row = {
  ok: true,
  symbol: "NVDA",
  token: answer.token,
  mark: 128,
  through: new Date(now).toISOString(),
  friday: 130,
};
const weekend = { ok: true, hold: { start, end }, marks: [row] };
const read = (a, w) => stockSession("NVDA", answer.token, a, w, undefined, now);
test("session failures never preserve an executable open verdict", () => {
  const open = { ...answer, verdict: "open", canExec: true };
  assert.equal(read(open).canExec, true);
  for (const patch of [
    { ok: false },
    { ageSec: 901 },
    { rowAt: start },
    { verdict: "new" },
    { token: "other" },
    { canExec: false },
  ]) {
    assert.equal(read({ ...open, ...patch }).verdict, "unknown");
  }
  assert.equal(read(undefined, weekend).mark.price, 128);
});
test("mark identity, coverage and reopen", () => {
  assert.equal(read(answer, weekend).reopen, end);
  assert.equal(read({ ...answer, verdict: "halted" }, weekend).reopen, null);
  for (const patch of [
    { token: "other" },
    { through: "2026-12-07T01:00:00Z" },
    { through: end },
    { mark: 0 },
  ]) {
    assert.equal(
      read(answer, { ...weekend, marks: [{ ...row, ...patch }] }).mark,
      null,
    );
  }
  assert.equal(
    read(answer, { ...weekend, unmarked: [{ symbol: "NVDA" }] }).mark,
    null,
  );
});
test("HF parity with USDG peg, shock, zero debt", () => {
  assert.equal(estimatedHf(2, 100, 0.65, 100), 1.3);
  assert.equal(estimatedHf(2, 85, 0.65, 100), 1.105);
  assert.equal(estimatedHf(2, 100, 0.65, 0), null);
});
test("local reopen and event validation", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "Asia/Makassar";
    assert.match(localTime(end), /0?9:00/);
    process.env.TZ = "UTC";
    assert.match(localTime(end), /0?1:00/);
  } finally {
    if (original) process.env.TZ = original;
    else delete process.env.TZ;
  }
  const event = { id: "event", symbol: "NVDA", type: "halt", at: start };
  assert.ok(isWeekendEvent(event));
  assert.equal(isWeekendEvent({ ...event, symbol: "WETH" }), false);
});

import { weekendNotices } from "../src/lib/weekendNotices.ts";
test("poll and webhook duplicates produce one wallet-position notice", () => {
  const event = {
    id: "e1",
    symbol: "NVDA",
    type: "halt",
    at: new Date(now).toISOString(),
  };
  const readNotices = (state, events) =>
    weekendNotices(
      state,
      events,
      "NVDA",
      null,
      null,
      null,
      1.3,
      20,
      1.5,
      null,
      now,
    );
  const first = readNotices({ since: now - 1000 }, [
    event,
    { ...event, symbol: "TSLA", id: "e2" },
    event,
  ]);
  assert.deepEqual(first.messages, ["Trading halted."]);
  assert.deepEqual(readNotices(first.state, [event]).messages, []);
});
test("move and simulated-HF alerts respect hold, threshold and repeated reads", () => {
  const notify = (state, price, hf, holdStart = start) =>
    weekendNotices(
      state,
      [],
      "NVDA",
      { price, holdStart, through: String(price) },
      0,
      hf,
      1.3,
      20,
      1.5,
      null,
      now,
    );
  const first = notify({}, 100, 1.5);
  const moved = notify(first.state, 96, 1.2);
  assert.equal(moved.messages.length, 2);
  assert.deepEqual(notify(moved.state, 96, 1.2).messages, []);
  assert.deepEqual(notify(moved.state, 110, 1.7, "new hold").messages, []);
});
