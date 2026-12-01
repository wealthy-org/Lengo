import Shell from "../app/Shell";

export const metadata = {
  title: "Lengo — Onchain Receipts & Security Proofs",
  description: "Public directory of every verified onchain transaction receipt on Robinhood Chain Mainnet (4663) and NEAR Intents cross-chain payouts.",
};

export default function ReceiptsLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
