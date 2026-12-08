import { NextResponse } from "next/server";
import {
  attachSessionCookie,
  delayMs,
  handleApiError,
  hashAccessCode,
  normalizeAccessCode,
  signSessionToken,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      await delayMs(1500);
      return NextResponse.json(
        { error: "Geçersiz erişim kodu" },
        { status: 401 }
      );
    }

    const rawCode =
      typeof body === "object" &&
      body !== null &&
      "code" in body &&
      typeof (body as { code: unknown }).code === "string"
        ? (body as { code: string }).code
        : "";

    const normalized = normalizeAccessCode(rawCode);
    if (normalized.length < 6 || normalized.length > 64) {
      await delayMs(1500);
      return NextResponse.json(
        { error: "Geçersiz erişim kodu" },
        { status: 401 }
      );
    }

    const codeHash = hashAccessCode(normalized);
    const sql = getDb();
    const rows = await sql`
      SELECT id, display_name, is_active
      FROM users
      WHERE code_hash = ${codeHash}
      LIMIT 1
    `;

    const user = rows[0] as
      | { id: string; display_name: string; is_active: boolean }
      | undefined;

    if (!user || !user.is_active) {
      // Kaba kuvvet (brute-force) saldırılarına karşı 1500 ms yapay gecikme
      await delayMs(1500);
      return NextResponse.json(
        { error: "Geçersiz erişim kodu" },
        { status: 401 }
      );
    }

    const authUser = {
      userId: user.id,
      displayName: user.display_name,
    };

    const token = await signSessionToken(authUser);
    const response = NextResponse.json({ user: authUser }, { status: 200 });
    return attachSessionCookie(response, token);
  } catch (error) {
    return handleApiError(error);
  }
}
