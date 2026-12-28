import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { BASE_MARKETS } from "@/lib/markets";

const APP_BASE = process.env.NEXT_PUBLIC_APP_URL || "https://www.lengoapp.tech";

async function ensureAlertsTable() {
  const sql = db();
  if (!sql) throw new Error("DATABASE_URL is not configured");
  await sql`
    CREATE TABLE IF NOT EXISTS position_alerts (
      account          TEXT PRIMARY KEY,
      hf_threshold     NUMERIC(8, 2) NOT NULL DEFAULT 1.30,
      telegram_chat_id TEXT,
      enabled          BOOLEAN NOT NULL DEFAULT TRUE,
      last_alerted_at  TIMESTAMPTZ,
      last_hf          NUMERIC(12, 4),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export async function sendTelegramAlert(
  chatId: string,
  text: string,
  marketId = "WETH"
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is not configured in .env.local" };
  }
  // Routes only serves Robinhood Chain markets; Base markets link straight to the market page.
  const direct = BASE_MARKETS.some((m) => m.id === marketId);
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: direct ? "Repay →" : "Repay from Any Chain →",
              url: direct ? `${APP_BASE}/app?market=${marketId}&act=Repay` : `${APP_BASE}/app/routes?preset=repay&mode=live&market=${marketId}`,
            },
            {
              text: "Top-Up Collateral →",
              url: direct ? `${APP_BASE}/app?market=${marketId}&act=Deposit` : `${APP_BASE}/app/routes?preset=collateral&mode=live`,
            },
          ],
        ],
      },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.description || `Telegram HTTP ${res.status}` };
  }
  return { ok: true };
}

export async function GET(req: NextRequest) {
  try {
    const account = req.nextUrl.searchParams.get("account")?.trim().toLowerCase();
    if (!account || !/^0x[a-f0-9]{40}$/.test(account)) {
      return NextResponse.json({ ok: false, error: "Valid EVM account required" }, { status: 400 });
    }
    await ensureAlertsTable();
    const sql = db()!;
    const rows = await sql`
      SELECT account, hf_threshold, telegram_chat_id, enabled, last_alerted_at, last_hf, updated_at
      FROM position_alerts
      WHERE account = ${account}
      LIMIT 1
    `;
    let row = rows[0] ?? null;

    // Auto-discover chat_id from @LengoAlertsBot /start <wallet> deep-link if not yet linked
    if ((!row || !row.telegram_chat_id) && process.env.TELEGRAM_BOT_TOKEN) {
      try {
        const upd = await fetch(
          `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates?limit=30`,
          { cache: "no-store" }
        ).then((r) => r.json());
        if (upd?.ok && Array.isArray(upd.result)) {
          for (let i = upd.result.length - 1; i >= 0; i--) {
            const msg = upd.result[i]?.message;
            const txt = String(msg?.text || "").trim().toLowerCase();
            const chatId = msg?.chat?.id ? String(msg.chat.id) : "";
            if (chatId && txt === `/start ${account}`) {
              await sql`
                INSERT INTO position_alerts (account, hf_threshold, telegram_chat_id, enabled, updated_at)
                VALUES (${account}, ${row ? Number(row.hf_threshold) : 1.3}, ${chatId}, TRUE, NOW())
                ON CONFLICT (account) DO UPDATE SET
                  telegram_chat_id = EXCLUDED.telegram_chat_id,
                  enabled = TRUE,
                  updated_at = NOW()
              `;
              const refreshed = await sql`
                SELECT account, hf_threshold, telegram_chat_id, enabled, last_alerted_at, last_hf, updated_at
                FROM position_alerts
                WHERE account = ${account}
                LIMIT 1
              `;
              row = refreshed[0] ?? row;
              break;
            }
          }
        }
      } catch {
        /* ignore transient Telegram polling error */
      }
    }

    return NextResponse.json({
      ok: true,
      botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      alert: row
        ? {
            account: row.account,
            hfThreshold: Number(row.hf_threshold),
            telegramChatId: row.telegram_chat_id ?? "",
            enabled: Boolean(row.enabled),
            lastAlertedAt: row.last_alerted_at,
            lastHf: row.last_hf !== null ? Number(row.last_hf) : null,
          }
        : null,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const account = String(body.account || "").trim().toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(account)) {
      return NextResponse.json({ ok: false, error: "Valid EVM account required" }, { status: 400 });
    }
    const hfThreshold = Math.max(1.01, Math.min(5.0, Number(body.hfThreshold) || 1.3));
    const telegramChatId = String(body.telegramChatId || "").trim();
    const enabled = body.enabled !== false;
    const sendTest = Boolean(body.test);

    await ensureAlertsTable();
    const sql = db()!;
    await sql`
      INSERT INTO position_alerts (account, hf_threshold, telegram_chat_id, enabled, updated_at)
      VALUES (${account}, ${hfThreshold}, ${telegramChatId || null}, ${enabled}, NOW())
      ON CONFLICT (account) DO UPDATE SET
        hf_threshold = EXCLUDED.hf_threshold,
        telegram_chat_id = EXCLUDED.telegram_chat_id,
        enabled = EXCLUDED.enabled,
        updated_at = NOW()
    `;

    let testResult: { ok: boolean; error?: string } | undefined;
    if (sendTest) {
      if (!telegramChatId) {
        return NextResponse.json({ ok: false, error: "Enter your Telegram Chat ID first" }, { status: 400 });
      }
      const shortAcct = `${account.slice(0, 6)}…${account.slice(-4)}`;
      testResult = await sendTelegramAlert(
        telegramChatId,
        [
          `🟢 <b>Lengo Position Alert — Test Connected</b>`,
          ``,
          `<b>Wallet:</b> <code>${shortAcct}</code>`,
          `<b>Alert Trigger:</b> Health Factor ≤ <b>${hfThreshold.toFixed(2)}</b>`,
          `<b>Network:</b> Robinhood Chain Mainnet (4663)`,
          ``,
          `You will receive an instant alert with 1-click recovery actions whenever any of your positions drop to or below this threshold.`,
        ].join("\n"),
        "WETH"
      );
      if (!testResult.ok) {
        return NextResponse.json({ ok: false, error: testResult.error }, { status: 502 });
      }
    }

    return NextResponse.json({
      ok: true,
      botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      testSent: Boolean(testResult?.ok),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
