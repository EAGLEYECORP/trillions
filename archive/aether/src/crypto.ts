// Keys, signatures and hashing. Ed25519 + SHA-256 from node:crypto, no dependencies.

import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as edSign,
  verify as edVerify,
} from "node:crypto";

/** A key pair as plain strings, so it can be stored and sent anywhere. */
export type KeyPair = {
  publicKey: string; // base64url raw Ed25519 public key (32 bytes)
  privateKey: string; // base64url raw Ed25519 private key (32 bytes). Keep secret.
};

export function generateKeys(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const jwk = privateKey.export({ format: "jwk" });
  return { publicKey: publicKey.export({ format: "jwk" }).x as string, privateKey: jwk.d as string };
}

export function sign(message: string, kp: KeyPair): string {
  const key = createPrivateKey({
    key: { kty: "OKP", crv: "Ed25519", x: kp.publicKey, d: kp.privateKey },
    format: "jwk",
  });
  return edSign(null, Buffer.from(message, "utf8"), key).toString("base64url");
}

export function verify(message: string, signature: string, publicKey: string): boolean {
  try {
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: publicKey }, format: "jwk" });
    return edVerify(null, Buffer.from(message, "utf8"), key, Buffer.from(signature, "base64url"));
  } catch {
    return false;
  }
}

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Deterministic JSON: object keys sorted, undefined dropped. Two parties hashing
 * the same data always get the same bytes, which signatures depend on.
 */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new Error("Non-finite numbers cannot be signed");
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}
