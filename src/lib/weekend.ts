export const stockSymbols = ["NVDA", "TSLA", "AAPL"] as const;
export type EventKind = "halt" | "reopen" | "close" | "weekend-mark";
export type WeekendEvent = {
  id: string;
  symbol: string;
  type: EventKind;
  at: string;
};
export type Mark = {
  price: number;
  through: string;
  final: boolean;
  friday: number | null;
  tx: string | null;
  writtenThrough: string | null;
  holdStart: string;
};
type Answer = {
  ok?: boolean;
  token?: string;
  symbol?: string;
  verdict?: string;
  canExec?: boolean;
  ageSec?: number;
  rowAt?: string;
  reason?: string;
  quoteAgeSec?: number;
  block?: number;
  source?: string;
};
type Hold = { start: string; end: string; state?: string };
type RawMark = {
  symbol: string;
  token: string;
  mark: number;
  ok: boolean;
  through: string;
  final: boolean;
  friday: number;
  written?: { tx?: string; through?: string };
};
export type Weekend = {
  ok: boolean;
  hold?: Hold;
  next?: Hold;
  marks?: RawMark[];
  unmarked?: { symbol: string }[];
};
export type Calendar = {
  ok: boolean;
  token: string;
  sessionName: string;
  sessionEndsAt: string;
};
export type Sessions = { ok: boolean; answers: Answer[] };

const labels = {
  open: "Open",
  closed: "Closed",
  halted: "Halted",
  weekend: "Closed · Weekend",
  unknown: "Status unknown",
};
export function stockSession(
  symbol: string,
  token: string,
  answer?: Answer,
  weekend?: Weekend,
  calendar?: Calendar,
  now = Date.now(),
) {
  const matches = (value?: string) =>
    value?.toLowerCase() === token.toLowerCase();
  const rowAt = matches(answer?.token) ? answer?.rowAt || "" : "";
  const elapsed = (now - Date.parse(rowAt)) / 1000;
  const ageSec = Math.ceil(Math.max(elapsed, answer?.ageSec ?? 0));
  const raw = answer?.verdict;
  const verdict =
    answer?.ok &&
    matches(answer.token) &&
    elapsed >= 0 &&
    ageSec <= 900 &&
    (raw === "halted" ||
      raw === "closed" ||
      raw === "weekend" ||
      (raw === "open" && answer.canExec === true))
      ? raw
      : "unknown";
  const hold = weekend?.ok ? weekend.hold : undefined;
  const active =
    hold && Date.parse(hold.start) <= now && now < Date.parse(hold.end);
  const row =
    active &&
    Array.isArray(weekend?.marks) &&
    !weekend.unmarked?.some((m) => m.symbol === symbol)
      ? weekend.marks.find((m) => m.symbol === symbol && matches(m.token))
      : undefined;
  let mark: Mark | null = null;
  if (
    row?.ok &&
    Number.isFinite(row.mark) &&
    row.mark > 0 &&
    Date.parse(row.through) >= Date.parse(hold!.start) &&
    Date.parse(row.through) <= now
  ) {
    const written = row.written;
    const writtenTime = Date.parse(written?.through || "");
    const tx =
      written?.tx &&
      /^0x[0-9a-f]{64}$/i.test(written.tx) &&
      writtenTime >= Date.parse(hold!.start) &&
      writtenTime <= Date.parse(row.through)
        ? written.tx
        : null;
    mark = {
      price: row.mark,
      through: row.through,
      final: row.final === true,
      friday: row.friday > 0 ? row.friday : null,
      holdStart: hold!.start,
      tx,
      writtenThrough: tx ? written!.through! : null,
    };
  }
  const calendarWeekend =
    calendar?.ok &&
    matches(calendar.token) &&
    calendar.sessionName === "weekend" &&
    Date.parse(calendar.sessionEndsAt) > now;
  const next = weekend?.ok ? weekend.next : undefined;
  const pendingHold =
    next && Date.parse(next.start) <= now && now < Date.parse(next.end);
  // A closed calendar segment only supplies a reopen when the session feed agrees on its boundary.
  const closedEnd =
    calendar?.ok &&
    matches(calendar.token) &&
    Date.parse(calendar.sessionEndsAt) > now &&
    answer?.reason?.includes(calendar.sessionEndsAt) &&
    /(?:reopen|closed until)/i.test(answer.reason)
      ? calendar.sessionEndsAt
      : null;
  const reopen =
    verdict === "weekend"
      ? active
        ? hold!.end
        : pendingHold
          ? next!.end
          : calendarWeekend
            ? calendar!.sessionEndsAt
            : null
      : verdict === "closed"
        ? closedEnd
        : null;
  return {
    symbol,
    token,
    verdict,
    label: labels[verdict],
    shortLabel: labels[verdict],
    canExec: verdict === "open",
    reason:
      verdict === "unknown"
        ? "Fresh session data unavailable."
        : answer?.reason || labels[verdict],
    rowAt,
    ageSec: Number.isFinite(ageSec) ? ageSec : -1,
    quoteAgeSec: answer?.quoteAgeSec ?? -1,
    block: answer?.block ?? 0,
    source: answer?.source || "HarmonicOracle",
    endpointUrl: "https://harmonicagent.solutions/api/keeper/session/" + symbol,
    reopen,
    mark,
    activeHold: Boolean(active),
  };
}
export type HarmonicSessionItem = ReturnType<typeof stockSession>;
export function estimatedHf(
  collateral: number,
  price: number,
  threshold: number,
  debt: number,
) {
  return debt > 0 ? (collateral * price * threshold) / debt : null;
}
export function isWeekendEvent(value: unknown): value is WeekendEvent {
  if (!value || typeof value !== "object") return false;
  const e = value as WeekendEvent;
  return (
    typeof e.id === "string" &&
    e.id.length > 0 &&
    e.id.length <= 160 &&
    stockSymbols.some((s) => s === e.symbol) &&
    ["halt", "close", "reopen", "weekend-mark"].includes(e.type) &&
    Number.isFinite(Date.parse(e.at))
  );
}
export const localTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });

export function sessionMessage(session: HarmonicSessionItem, timeZone?: string) {
  if (session.verdict === "open") return "The stock market is open.";
  if (session.verdict === "unknown") return "We couldn’t confirm the latest market hours.";
  if (session.verdict === "halted") return "Trading is paused. A reopening time hasn’t been announced.";
  return session.reopen ? "Scheduled to reopen " + (timeZone ? new Date(session.reopen).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" }) : localTime(session.reopen)) + "." : "A reopening time hasn’t been confirmed.";
}
