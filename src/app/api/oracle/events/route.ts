import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { isWeekendEvent, type WeekendEvent } from "@/lib/weekend";

export async function POST(req: Request) {
  const secret = process.env.HARMONIC_WEBHOOK_SECRET;
  const sql = db();
  if (!secret || !sql) return new Response(null, { status: 503 });
  const ts = req.headers.get("x-harmonic-timestamp") || "";
  const sig = req.headers.get("x-harmonic-signature") || "";
  if (
    !/^\d{1,12}$/.test(ts) ||
    Math.abs(Date.now() / 1000 - Number(ts)) > 300 ||
    !/^v1=[a-f0-9]{64}$/.test(sig)
  )
    return new Response(null, { status: 401 });
  const body = await req.text();
  const expected = createHmac("sha256", secret)
    .update(ts + "." + body)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(sig.slice(3), "hex")))
    return new Response(null, { status: 401 });
  let e: unknown;
  try {
    e = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!isWeekendEvent(e)) return new Response(null, { status: 400 });
  await sql`insert into harmonic_event (id, symbol, kind, observed_at) values (${e.id}, ${e.symbol}, ${e.type}, ${e.at}) on conflict do nothing`;
  return new Response(null, { status: 204 });
}

async function poll() {
  const r = await fetch("https://harmonicagent.solutions/api/keeper", {
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(5500),
  });
  if (!r.ok) return [];
  const body = await r.json();
  return body.ok && Array.isArray(body.recent)
    ? (body.recent.filter(isWeekendEvent) as WeekendEvent[])
    : [];
}

export async function GET() {
  const sql = db();
  const [stored, recent] = await Promise.all([
    sql
      ? sql`select id, symbol, kind as type, observed_at as at from harmonic_event where observed_at > now() - interval '24 hours' order by observed_at desc limit 300`.catch(
          () => [],
        )
      : [],
    poll().catch(() => []),
  ]);
  const unique = new Map<string, WeekendEvent>();
  for (const e of [...stored, ...recent])
    if (isWeekendEvent(e)) unique.set(e.id, e);
  return Response.json({
    events: Array.from(unique.values()).sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at),
    ),
  });
}
