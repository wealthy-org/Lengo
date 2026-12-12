import { MAINNET_MARKETS } from "@/lib/markets";
import {
  stockSession,
  stockSymbols,
  type Sessions,
  type Weekend,
  type Calendar,
} from "@/lib/weekend";

async function read<T>(path: string): Promise<T | undefined> {
  try {
    const response = await fetch(
      "https://harmonicagent.solutions/api/" + path,
      { next: { revalidate: 30 }, signal: AbortSignal.timeout(6000) },
    );
    if (response.ok) return (await response.json()) as T;
  } catch {
    /* Each source can fail independently. */
  }
}

export async function GET() {
  const [batch, weekend, calendars] = await Promise.all([
    read<Sessions>("keeper/session?tokens=" + stockSymbols.join(",")),
    read<Weekend>("weekend"),
    Promise.all(
      stockSymbols.map((symbol) => read<Calendar>("riskfeed/" + symbol)),
    ),
  ]);
  const sessions = Object.fromEntries(
    stockSymbols.map((symbol, i) => {
      const token = MAINNET_MARKETS.find((m) => m.id === symbol)!.collateral;
      const row =
        batch?.ok && Array.isArray(batch.answers)
          ? batch.answers.find((a) => a?.symbol === symbol)
          : undefined;
      return [symbol, stockSession(symbol, token, row, weekend, calendars[i])];
    }),
  );
  return Response.json({
    ok: true,
    at: new Date().toISOString(),
    sessions,
    upstream:
      "https://harmonicagent.solutions/api/keeper/session?tokens=NVDA,TSLA,AAPL",
    riskFeedContract: "0xd91e56a9999974a1319150cd6fa00bc87cc2d91d",
    sessionOracleContract: "0x938097252667b9efac600c8dd1826f54eae96881",
  });
}
