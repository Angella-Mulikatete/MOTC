/**
 * Local Lightning address for testing buys on Polar regtest: serves bob@localhost:<port>
 * (LUD-06/16) and issues invoices from the Polar "bob" node, so a buy pays out to bob.
 *
 *   bun run lnurl:dev          # then enter bob@localhost:4040 as the Lightning address
 *
 * Reads bob's node from TEST_LND_PAYER_REST_URL / _MACAROON_HEX / _TLS_CERT_PATH (.env.test.local),
 * port from LNURL_DEV_PORT (default 4040). The app must run with LNURL_ALLOW_HTTP=true
 * (regtest only; refused on mainnet), otherwise local addresses are rejected.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import nextEnv from "@next/env";
import { LndClient } from "@/server/providers/lightning/lnd/lnd-client";

nextEnv.loadEnvConfig(process.cwd());
for (const line of readFileSync(".env.test.local", "utf8").split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
}

const required = ["TEST_LND_PAYER_REST_URL", "TEST_LND_PAYER_MACAROON_HEX", "TEST_LND_PAYER_TLS_CERT_PATH"];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing ${missing.join(", ")} (set them in .env.test.local, see bun run polar:setup)`);
  process.exit(1);
}

const bob = new LndClient({
  restUrl: process.env.TEST_LND_PAYER_REST_URL!,
  macaroonHex: process.env.TEST_LND_PAYER_MACAROON_HEX!,
  tlsCertPem: readFileSync(process.env.TEST_LND_PAYER_TLS_CERT_PATH!, "utf8"),
});

const PORT = Number(process.env.LNURL_DEV_PORT ?? 4040);
const NAME = "bob";
const metadata = JSON.stringify([["text/plain", "Pay bob on regtest"]]);
const sha256 = (data: string) => createHash("sha256").update(data).digest();

const server = createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  res.setHeader("Content-Type", "application/json");
  try {
    if (url.pathname === `/.well-known/lnurlp/${NAME}`) {
      res.end(JSON.stringify({ tag: "payRequest", callback: `http://localhost:${PORT}/cb`, minSendable: 1_000, maxSendable: 100_000_000_000, metadata }));
    } else if (url.pathname === "/cb") {
      const amountMsat = url.searchParams.get("amount");
      const invoice = await bob.call<{ payment_request: string }>("POST", "/v1/invoices", {
        value_msat: amountMsat,
        description_hash: sha256(metadata).toString("base64"),
      });
      console.log(`[lnurl] invoice for ${Number(amountMsat) / 1000} sats issued by bob`);
      res.end(JSON.stringify({ pr: invoice.payment_request, routes: [] }));
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ status: "ERROR", reason: "not found" }));
    }
  } catch (error) {
    console.error("[lnurl]", (error as Error).message);
    res.statusCode = 500;
    res.end(JSON.stringify({ status: "ERROR", reason: (error as Error).message }));
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`[lnurl] Lightning address ready: ${NAME}@localhost:${PORT} (pays Polar bob)`));
