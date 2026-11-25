import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Purpose-bound secrets from one master key (HKDF): AES-256-GCM encryption and HMAC
 * signing. Different `purpose` labels give unrelated keys, so one master can't be
 * used to forge something it was never meant for.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(masterKeyBase64: string, purpose: string) {
    const master = Buffer.from(masterKeyBase64, "base64");
    if (master.length !== 32) throw new Error("Master key must be 32 bytes");
    this.key = Buffer.from(hkdfSync("sha256", master, "", `motc:${purpose}`, 32));
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
  }

  decrypt(payload: string): string {
    const [version, iv, tag, data] = payload.split(":");
    if (version !== "v1") throw new Error(`Unsupported secret version: ${version}`);
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  }

  sign(value: string): string {
    return createHmac("sha256", this.key).update(value).digest("base64url");
  }

  verify(value: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(value));
    const given = Buffer.from(signature);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}
