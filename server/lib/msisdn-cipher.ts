import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

const VERSION = "v1";

/**
 * Phone numbers at rest: AES-256-GCM for the stored value, HMAC-SHA256 for an
 * equality-searchable hash. Both subkeys are derived from one master key (HKDF).
 */
export class MsisdnCipher {
  private readonly encKey: Buffer;
  private readonly hashKey: Buffer;

  constructor(masterKeyBase64: string) {
    const master = Buffer.from(masterKeyBase64, "base64");
    if (master.length !== 32) throw new Error("MSISDN key must be 32 bytes");
    this.encKey = Buffer.from(hkdfSync("sha256", master, "", "motc:msisdn:enc", 32));
    this.hashKey = Buffer.from(hkdfSync("sha256", master, "", "motc:msisdn:hash", 32));
  }

  encrypt(msisdn: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encKey, iv);
    const data = Buffer.concat([cipher.update(msisdn, "utf8"), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64"))).join(":");
  }

  decrypt(payload: string): string {
    const [version, iv, tag, data] = payload.split(":");
    if (version !== VERSION) throw new Error(`Unsupported msisdn cipher version: ${version}`);
    const decipher = createDecipheriv("aes-256-gcm", this.encKey, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  }

  hash(msisdn: string): string {
    return createHmac("sha256", this.hashKey).update(msisdn).digest("hex");
  }
}
