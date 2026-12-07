import { NextResponse } from "next/server";
import { createPublicClient, formatUnits, http, type Address } from "viem";
import { db } from "@/lib/db";
import { marketAbi } from "@/lib/abi";
import { rhMainnet } from "@/lib/chain";
import { MAINNET_MARKETS } from "@/lib/markets";
import { sendTelegramAlert } from "../route";

const client = createPublicClient({
  chain: rhMainnet,
  transport: http("https://4663.rpc.thirdweb.com"),
});

export async function GET() {
  try {
    const sql = db();
    if (!sql) return NextResponse.json({ ok: false, error: "DATABASE_URL not configured" }, { status: 500 });
    const subs = await sql`
      SELECT account, hf_threshold, telegram_chat_id, last_alerted_at
      FROM position_alerts
      WHERE enabled = TRUE
        AND telegram_chat_id IS NOT NULL
        AND telegram_chat_id <> ''
    `;

    let checked = 0;
    let alerted = 0;

    for (const sub of subs) {
      const account = sub.account as Address;
      const threshold = Number(sub.hf_threshold);
      const chatId = String(sub.telegram_chat_id);
      const lastAlertMs = sub.last_alerted_at ? new Date(sub.last_alerted_at).getTime() : 0;
      const cooldownActive = Date.now() - lastAlertMs < 30 * 60 * 1000; // 30-min cooldown

      const deployedMarkets = MAINNET_MARKETS.filter((m) => !!m.market);
      const calls = deployedMarkets.flatMap((m) => [
        { address: m.market!, abi: marketAbi, functionName: "healthFactor" as const, args: [account] },
        { address: m.market!, abi: marketAbi, functionName: "debtOf" as const, args: [account] },
      ]);

      const res = await client.multicall({ contracts: calls, allowFailure: true });
      checked++;

      let minHf = Infinity;
      let worstMarket = deployedMarkets[0];
      let worstDebt = 0;

      for (let i = 0; i < deployedMarkets.length; i++) {
        const hfRaw = res[i * 2]?.result as bigint | undefined;
        const debtRaw = res[i * 2 + 1]?.result as bigint | undefined;
        const debt = debtRaw ? Number(formatUnits(debtRaw, deployedMarkets[i].debtDecimals)) : 0;
        if (debt <= 0 || !hfRaw) continue;
        const hf = Number(formatUnits(hfRaw, 18));
        if (hf < minHf) {
          minHf = hf;
          worstMarket = deployedMarkets[i];
          worstDebt = debt;
        }
      }

      if (minHf < Infinity) {
        await sql`
          UPDATE position_alerts SET last_hf = ${minHf}, updated_at = NOW() WHERE account = ${account.toLowerCase()}
        `;
        if (minHf <= threshold && !cooldownActive) {
          const shortAcct = `${account.slice(0, 6)}…${account.slice(-4)}`;
          const sent = await sendTelegramAlert(
            chatId,
            [
              `⚠️ <b>Lengo Health Factor Alert — ${worstMarket.pair}</b>`,
              ``,
              `<b>Wallet:</b> <code>${shortAcct}</code>`,
              `<b>Current HF:</b> <b>${minHf.toFixed(2)}</b> (Your threshold: ${threshold.toFixed(2)})`,
              `<b>Outstanding Debt:</b> $${worstDebt.toFixed(2)} USDG`,
              ``,
              `Tap below to repay from any chain or top up collateral before liquidation (HF &lt; 1.00):`,
            ].join("\n"),
            worstMarket.id
          );
          if (sent.ok) {
            alerted++;
            await sql`
              UPDATE position_alerts SET last_alerted_at = NOW() WHERE account = ${account.toLowerCase()}
            `;
          }
        }
      }
    }

    return NextResponse.json({ ok: true, checked, alerted });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
