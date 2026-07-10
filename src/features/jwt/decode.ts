export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
}

export interface ClaimTime {
  claim: "exp" | "iat" | "nbf";
  epoch: number;
  date: Date;
}

export function decodeJwt(token: string): DecodedJwt {
  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    throw new Error(
      `JWT は "header.payload.signature" の3パート構成ですが、${parts.length} パートしかありません`,
    );
  }
  return {
    header: decodePart(parts[0], "header"),
    payload: decodePart(parts[1], "payload"),
    signature: parts[2],
  };
}

function decodePart(part: string, name: string): Record<string, unknown> {
  let json: string;
  try {
    json = base64UrlDecode(part);
  } catch {
    throw new Error(`${name} を base64url としてデコードできません`);
  }
  try {
    const value = JSON.parse(json);
    if (typeof value !== "object" || value === null) {
      throw new Error();
    }
    return value as Record<string, unknown>;
  } catch {
    throw new Error(`${name} が JSON オブジェクトではありません`);
  }
}

function base64UrlDecode(input: string): string {
  const base64 = input.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function extractTimes(payload: Record<string, unknown>): ClaimTime[] {
  const claims = ["exp", "iat", "nbf"] as const;
  return claims.flatMap((claim) => {
    const value = payload[claim];
    if (typeof value !== "number") return [];
    return [{ claim, epoch: value, date: new Date(value * 1000) }];
  });
}

export function isExpired(payload: Record<string, unknown>, now = Date.now()): boolean | null {
  const exp = payload.exp;
  if (typeof exp !== "number") return null;
  return exp * 1000 < now;
}
