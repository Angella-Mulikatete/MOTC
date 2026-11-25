/**
 * Prepares a Polar regtest network for MOTC testing: funds alice (desk) and bob (user wallet)
 * and opens a balanced alice→bob channel, so payments work in both directions.
 * Idempotent: skips the channel if one is already open.
 *
 *   bun run polar:setup
 *
 * Reads TEST_LND_* (alice) and TEST_LND_PAYER_* (bob) from .env.test.local.
 */
import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import { LndClient } from "@/server/providers/lightning/lnd/lnd-client";

// Load .env.test.local (Next's loader picks the file set by NODE_ENV).
Object.assign(process.env, { NODE_ENV: "test" });
nextEnv.loadEnvConfig(process.cwd());

const BITCOIND = process.env.POLAR_BITCOIND_RPC ?? "http://polaruser:polarpass@127.0.0.1:18444";
const CHANNEL_SATS = 1_000_000;

const node = (prefix: string) =>
  new LndClient({
    restUrl: process.env[`${prefix}_REST_URL`]!,
    macaroonHex: process.env[`${prefix}_MACAROON_HEX`]!,
    tlsCertPem: readFileSync(process.env[`${prefix}_TLS_CERT_PATH`]!, "utf8"),
  });

async function bitcoind<T>(method: string, params: unknown[] = []): Promise<T> {
  const url = new URL(BITCOIND);
  const auth = Buffer.from(`${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`).toString("base64");
  const res = await fetch(`${url.protocol}//${url.host}/`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "1.0", id: "motc", method, params }),
  });
  const body = (await res.json()) as { result: T; error?: { message: string } };
  if (body.error) throw new Error(`bitcoind ${method}: ${body.error.message}`);
  return body.result;
}

const mine = async (blocks: number, to?: string) =>
  bitcoind("generatetoaddress", [blocks, to ?? (await bitcoind<string>("getnewaddress"))]);

const newAddress = async (lnd: LndClient) => (await lnd.call<{ address: string }>("GET", "/v1/newaddress?type=0")).address;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const alice = node("TEST_LND");
const bob = node("TEST_LND_PAYER");

const [aliceInfo, bobInfo] = await Promise.all([
  alice.call<{ identity_pubkey: string; alias: string; synced_to_chain: boolean }>("GET", "/v1/getinfo"),
  bob.call<{ identity_pubkey: string; alias: string }>("GET", "/v1/getinfo"),
]);
console.log(`alice ${aliceInfo.identity_pubkey.slice(0, 16)}…  bob ${bobInfo.identity_pubkey.slice(0, 16)}…`);

const { channels = [] } = await alice.call<{ channels?: { remote_pubkey: string; capacity: string; local_balance: string }[] }>(
  "GET",
  "/v1/channels",
);
const existing = channels.find((c) => c.remote_pubkey === bobInfo.identity_pubkey);
if (existing) {
  console.log(`channel already open: capacity ${existing.capacity}, alice local ${existing.local_balance}`);
  process.exit(0);
}
const { pending_open_channels = [] } = await alice.call<{ pending_open_channels?: { channel: { remote_node_pub: string } }[] }>(
  "GET",
  "/v1/channels/pending",
);
if (pending_open_channels.some((p) => p.channel.remote_node_pub === bobInfo.identity_pubkey)) {
  await mine(6);
  console.log("channel to bob was pending; mined 6 blocks to confirm it");
  process.exit(0);
}

// Coinbase outputs need 100 confirmations: mine 101 blocks to each node.
await mine(101, await newAddress(alice));
await mine(101, await newAddress(bob));
console.log("mined 202 blocks; waiting for wallets to see funds…");
for (let i = 0; i < 30; i++) {
  const { confirmed_balance } = await alice.call<{ confirmed_balance: string }>("GET", "/v1/balance/blockchain");
  if (Number(confirmed_balance) > CHANNEL_SATS) break;
  await sleep(1_000);
}

// Inside Polar's Docker network each node listens on <name>:9735.
await alice
  .call("POST", "/v1/peers", { addr: { pubkey: bobInfo.identity_pubkey, host: `${bobInfo.alias}:9735` }, perm: true })
  .catch((e: Error) => {
    if (!/already connected/.test(e.message)) throw e;
  });

const { funding_txid_str } = await alice.call<{ funding_txid_str?: string }>("POST", "/v1/channels", {
  node_pubkey_string: bobInfo.identity_pubkey,
  local_funding_amount: String(CHANNEL_SATS),
  push_sat: String(CHANNEL_SATS / 2),
});

// Confirm only once the funding tx is in the mempool, then wait for the channel to go active.
for (let i = 0; i < 30 && funding_txid_str; i++) {
  if ((await bitcoind<string[]>("getrawmempool")).includes(funding_txid_str)) break;
  await sleep(1_000);
}
await mine(6);
for (let i = 0; i < 60; i++) {
  const { num_active_channels } = await alice.call<{ num_active_channels?: number }>("GET", "/v1/getinfo");
  if ((num_active_channels ?? 0) > 0) break;
  await sleep(2_000);
}
console.log(`opened ${CHANNEL_SATS} sat channel alice→bob (half pushed to bob) and confirmed it`);
