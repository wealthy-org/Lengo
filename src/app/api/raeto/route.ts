import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { MAINNET_USDG } from "@/lib/chain";

export const dynamic = "force-dynamic";

const API = "https://api.raeto.cc";
// Last payTo seen when this flow was reviewed (18 Dec 2026). Used only to flag a change, never as the source.
const REVIEWED_PAYTO = "0xf0cc2fe5a90a3bb784de818f6e2061fd99c236bf";

async function get(path: string) {
  const res = await fetch(`${API}${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function GET() {
  try {
    const [agents, health] = await Promise.all([get("/v1/agents"), get("/health")]);
    const payTo: unknown = agents?.usdg?.payTo;
    const token: unknown = agents?.usdg?.token;
    const treasury: unknown = health?.treasury;
    const problems: string[] = [];
    if (agents?.chainId !== 4663) problems.push("Raeto reports a chain other than Robinhood Chain (4663).");
    if (typeof payTo !== "string" || !isAddress(payTo)) problems.push("Raeto returned no valid payTo address.");
    if (typeof token !== "string" || !same(token, MAINNET_USDG)) problems.push("Raeto's USDG token does not match Lengo's USDG.");
    if (typeof treasury !== "string" || typeof payTo !== "string" || !same(treasury, payTo))
      problems.push("payTo in /v1/agents does not match treasury in /health.");
    if (problems.length) return NextResponse.json({ ok: false, error: problems.join(" ") }, { status: 502 });
    const addr = getAddress(payTo as string);
    return NextResponse.json({ ok: true, payTo: addr, changed: !same(addr, REVIEWED_PAYTO), checkedAt: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Could not reach Raeto: ${(e as Error).message}` }, { status: 502 });
  }
}
