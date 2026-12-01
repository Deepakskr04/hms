export type UserRole = "ADMIN" | "OWNER";

export interface SessionPayload {
  userId: string;
  username: string;
  name: string;
  role: UserRole;
  exp: number;
}

export const SESSION_COOKIE_NAME = "hms_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "hms-fallback-dev-secret-do-not-use-without-env"
  );
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (base64Url.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(
  payload: Omit<SessionPayload, "exp">
): Promise<string> {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };
  const encoder = new TextEncoder();
  const dataBytes = encoder.encode(JSON.stringify(fullPayload));
  const encodedPayload = bytesToBase64Url(dataBytes);

  const key = await getHmacKey(getSecret());
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(encodedPayload)
  );
  const encodedSig = bytesToBase64Url(new Uint8Array(sigBuffer));

  return `${encodedPayload}.${encodedSig}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const encoder = new TextEncoder();
    const key = await getHmacKey(getSecret());
    const sigBytes = base64UrlToBytes(encodedSig);
    const sigArrayBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigArrayBuffer,
      encoder.encode(encodedPayload)
    );

    if (!valid) return null;

    const payloadBytes = base64UrlToBytes(encodedPayload);
    const payloadJson = new TextDecoder().decode(payloadBytes);
    const parsed = JSON.parse(payloadJson) as SessionPayload;

    if (!parsed.userId || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.role !== "ADMIN" && parsed.role !== "OWNER") return null;

    return parsed;
  } catch {
    return null;
  }
}
