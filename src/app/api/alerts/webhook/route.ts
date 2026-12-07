import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendTelegramAlert } from "../route";

export async function POST(req: NextRequest) {
  try {
    const update = await req.json();
    const msg = update?.message;
    const chatId = msg?.chat?.id ? String(msg.chat.id) : "";
    const text = String(msg?.text || "").trim();

    if (!chatId || !text.startsWith("/start")) {
      return NextResponse.json({ ok: true });
    }

    const maybeAcct = text.replace(/^\/start\s*/i, "").trim().toLowerCase();
    const isWallet = /^0x[a-f0-9]{40}$/.test(maybeAcct);

    if (isWallet) {
      const sql = db();
      if (sql) {
        await sql`
          INSERT INTO position_alerts (account, hf_threshold, telegram_chat_id, enabled, updated_at)
          VALUES (${maybeAcct}, 1.30, ${chatId}, TRUE, NOW())
          ON CONFLICT (account) DO UPDATE SET
            telegram_chat_id = EXCLUDED.telegram_chat_id,
            enabled = TRUE,
            updated_at = NOW()
        `;
      }
      const shortAcct = `${maybeAcct.slice(0, 6)}…${maybeAcct.slice(-4)}`;
      await sendTelegramAlert(
        chatId,
        [
          `🟢 <b>Lengo Alerts Connected!</b>`,
          ``,
          `<b>Wallet:</b> <code>${shortAcct}</code>`,
          `<b>Default Trigger:</b> Health Factor ≤ <b>1.30</b>`,
          `<b>Network:</b> Robinhood Chain Mainnet (4663)`,
          ``,
          `You're all set — you will receive an instant alert here whenever your position nears liquidation.`,
        ].join("\n"),
        "WETH"
      );
    } else {
      await sendTelegramAlert(
        chatId,
        [
          `👋 <b>Welcome to Lengo Alerts!</b>`,
          ``,
          `Your Telegram Chat ID is: <code>${chatId}</code>`,
          ``,
          `To link your wallet automatically, open <b>lengoapp.tech/app/positions</b> and click <b>1-Click Connect @LengoAlertsBot</b>.`,
        ].join("\n"),
        "WETH"
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
