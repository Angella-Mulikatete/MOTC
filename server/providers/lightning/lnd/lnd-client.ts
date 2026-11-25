import { request } from "node:https";
import { ProviderError } from "../../provider-error";

export interface LndConfig {
  /** e.g. https://127.0.0.1:8081 (Polar shows the REST host per node). */
  restUrl: string;
  /** Admin macaroon, hex-encoded. */
  macaroonHex: string;
  /** PEM contents of the node's tls.cert (self-signed; pinned as the only trusted CA). */
  tlsCertPem: string;
}

const TIMEOUT_MS = 30_000;

/** LND REST client over node:https so the node's self-signed cert can be pinned. */
export class LndClient {
  constructor(private readonly config: LndConfig) {}

  async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const url = new URL(path, this.config.restUrl);
    const payload = body === undefined ? undefined : JSON.stringify(body);

    return new Promise<T>((resolve, reject) => {
      const req = request(
        url,
        {
          method,
          ca: this.config.tlsCertPem,
          headers: {
            "Grpc-Metadata-macaroon": this.config.macaroonHex,
            ...(payload && { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }),
          },
          timeout: TIMEOUT_MS,
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            const status = res.statusCode ?? 0;
            if (status >= 200 && status < 300) return resolve(JSON.parse(data || "{}") as T);
            reject(new ProviderError("lnd", `HTTP ${status} ${data.slice(0, 300)}`, status >= 500, status));
          });
        },
      );
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", (error) => reject(new ProviderError("lnd", `request failed: ${error.message}`, true)));
      if (payload) req.write(payload);
      req.end();
    });
  }
}
