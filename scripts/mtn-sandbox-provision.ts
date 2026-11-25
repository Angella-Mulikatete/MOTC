/**
 * Creates MTN MoMo *sandbox* API users and keys for Collection and Disbursement.
 * Needs only the two subscription keys from https://momodeveloper.mtn.com (Profile → Subscriptions).
 *
 *   MTN_COLLECTION_SUBSCRIPTION_KEY=… MTN_DISBURSEMENT_SUBSCRIPTION_KEY=… bun run mtn:sandbox
 *
 * Prints the lines to paste into .env.local. Sandbox only: live credentials come from MTN onboarding.
 *
 * MTN only delivers callbacks to the host registered on the API user, so set MTN_CALLBACK_URL
 * (e.g. your tunnel URL + /api/callbacks/mtn) before running this; without it the host is "localhost".
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const BASE = "https://sandbox.momodeveloper.mtn.com";
const CALLBACK_HOST = process.env.MTN_CALLBACK_URL ? new URL(process.env.MTN_CALLBACK_URL).hostname : "localhost";

async function provision(product: "COLLECTION" | "DISBURSEMENT") {
  const subscriptionKey = process.env[`MTN_${product}_SUBSCRIPTION_KEY`];
  if (!subscriptionKey) throw new Error(`MTN_${product}_SUBSCRIPTION_KEY is not set`);
  const apiUser = crypto.randomUUID();
  const headers = { "Ocp-Apim-Subscription-Key": subscriptionKey, "Content-Type": "application/json" };

  const created = await fetch(`${BASE}/v1_0/apiuser`, {
    method: "POST",
    headers: { ...headers, "X-Reference-Id": apiUser },
    body: JSON.stringify({ providerCallbackHost: CALLBACK_HOST }),
  });
  if (created.status !== 201) throw new Error(`${product}: creating API user failed (${created.status} ${await created.text()})`);

  const keyRes = await fetch(`${BASE}/v1_0/apiuser/${apiUser}/apikey`, { method: "POST", headers });
  if (keyRes.status !== 201) throw new Error(`${product}: creating API key failed (${keyRes.status} ${await keyRes.text()})`);
  const { apiKey } = (await keyRes.json()) as { apiKey: string };
  return [`MTN_${product}_API_USER=${apiUser}`, `MTN_${product}_API_KEY=${apiKey}`];
}

const lines = [...(await provision("COLLECTION")), ...(await provision("DISBURSEMENT"))];
console.log([`# MTN MoMo sandbox (add to .env.local); callback host: ${CALLBACK_HOST}`, "MTN_TARGET_ENVIRONMENT=sandbox", "MTN_CURRENCY=EUR", ...lines].join("\n"));
