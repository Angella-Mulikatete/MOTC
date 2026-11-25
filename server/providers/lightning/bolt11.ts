import { decode } from "light-bolt11-decoder";

export interface DecodedInvoice {
  /** Undefined for amountless invoices. */
  amountMsat?: bigint;
  paymentHash: string;
  descriptionHash?: string;
  /** "bc" mainnet, "tb" testnet/signet, "bcrt" regtest. */
  network: string;
  expiresAt: Date;
}

type LooseSection = { name: string; value?: unknown };

/** Typed view over a BOLT11 invoice (no signature check; used to verify amounts and hashes). */
export function decodeBolt11(bolt11: string): DecodedInvoice {
  const decoded = decode(bolt11.trim().toLowerCase().replace(/^lightning:/, ""));
  const sections = decoded.sections as LooseSection[];
  const value = (name: string) => sections.find((s) => s.name === name)?.value;

  const timestamp = Number(value("timestamp"));
  const amount = value("amount");
  const network = sections.find((s) => s.name === "coin_network") as { value?: { bech32: string } } | undefined;

  return {
    amountMsat: amount === undefined ? undefined : BigInt(amount as string),
    paymentHash: String(value("payment_hash")),
    descriptionHash: value("description_hash") as string | undefined,
    network: network?.value?.bech32 ?? "unknown",
    expiresAt: new Date((timestamp + decoded.expiry) * 1000),
  };
}
