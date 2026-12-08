import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { getDb, isValidUuid } from "./db";
import type { AuthUser } from "./types";

export const SESSION_COOKIE_NAME = "km_basi_session";
export const SESSION_MAX_AGE_SECONDS = 31536000; // 1 yıl

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 net karakter (0/O/1/I hariç)

export class AuthError extends Error {
  readonly status: number;

  constructor(message = "Yetkisiz erişim", status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export function normalizeAccessCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

export function hashAccessCode(raw: string): string {
  const normalized = normalizeAccessCode(raw);
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Yüksek entropili kişisel erişim kodu üretir (örn: YAKIT-7K9M2R4P).
 */
export function generateAccessCode(randomLength = 8): string {
  const bytes = crypto.randomBytes(randomLength);
  let suffix = "";
  for (let i = 0; i < randomLength; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `YAKIT-${suffix}`;
}

function getSessionSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET ortam değişkeni en az 32 karakter olacak şekilde tanımlanmalıdır."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: AuthUser): Promise<string> {
  const key = getSessionSecretKey();
  return new SignJWT({
    userId: user.userId,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(key);
}

export async function verifySessionToken(
  token: string
): Promise<AuthUser | null> {
  try {
    const key = getSessionSecretKey();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });
    const userId = payload.userId;
    const displayName = payload.displayName;
    if (
      typeof userId !== "string" ||
      !isValidUuid(userId) ||
      typeof displayName !== "string"
    ) {
      return null;
    }
    return { userId, displayName };
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  response: NextResponse,
  token: string
): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

/**
 * Tüm korumalı API uç noktaları için merkezi kimlik doğrulama ve aktiflik kontrolü.
 * Çerezi doğrular ve veritabanında kullanıcının hâlâ is_active = TRUE olduğunu onaylar.
 */
export async function requireAuth(): Promise<AuthUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    throw new AuthError("Oturum bulunamadı", 401);
  }

  const claims = await verifySessionToken(token);
  if (!claims) {
    throw new AuthError("Oturum geçersiz veya süresi dolmuş", 401);
  }

  const sql = getDb();
  const rows = await sql`
    SELECT id, display_name, is_active
    FROM users
    WHERE id = ${claims.userId}
    LIMIT 1
  `;

  const user = rows[0] as
    | { id: string; display_name: string; is_active: boolean }
    | undefined;

  if (!user || !user.is_active) {
    throw new AuthError("Erişim yetkiniz devre dışı bırakılmış", 401);
  }

  return {
    userId: user.id,
    displayName: user.display_name,
  };
}

/**
 * Yönetici anahtarını sabit zamanlı (timing-safe) olarak doğrular.
 */
export function verifyAdminKey(candidate: string | null | undefined): boolean {
  const expected = process.env.ADMIN_KEY;
  if (!expected || !candidate) return false;

  const expectedHash = crypto.createHash("sha256").update(expected, "utf8").digest();
  const candidateHash = crypto.createHash("sha256").update(candidate, "utf8").digest();
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

export function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function handleApiError(error: unknown): NextResponse {
  unstable_rethrow(error);

  if (error instanceof AuthError) {
    const res = NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
    if (error.status === 401) {
      clearSessionCookie(res);
    }
    return res;
  }

  console.error("[API Error]", error);
  const message =
    error instanceof Error && error.message.includes("ortam değişkeni")
      ? error.message
      : "Sunucu tarafında beklenmeyen bir hata oluştu";
  return NextResponse.json({ error: message }, { status: 500 });
}
