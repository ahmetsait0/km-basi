import { NextResponse } from "next/server";
import {
  delayMs,
  generateAccessCode,
  handleApiError,
  hashAccessCode,
  verifyAdminKey,
} from "@/lib/auth";
import { getDb, isValidUuid } from "@/lib/db";
import type { AdminUserSummary } from "@/lib/types";

function getAdminKeyFromHeader(request: Request): string {
  return request.headers.get("x-admin-key")?.trim() ?? "";
}

function getOriginFromRequest(request: Request): string {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  if (host) {
    const proto =
      forwardedProto || (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return new URL(request.url).origin;
}

export async function GET(request: Request) {
  try {
    const adminKey = getAdminKeyFromHeader(request);
    if (!verifyAdminKey(adminKey)) {
      await delayMs(1000);
      return NextResponse.json(
        { error: "Geçersiz yönetici anahtarı" },
        { status: 401 }
      );
    }

    const sql = getDb();
    const rows = await sql`
      SELECT
        u.id,
        u.display_name,
        u.is_active,
        u.created_at,
        (SELECT COUNT(*)::int FROM vehicles v WHERE v.user_id = u.id) AS vehicle_count,
        (SELECT COUNT(*)::int FROM fuel_records r WHERE r.user_id = u.id) AS record_count
      FROM users u
      ORDER BY u.created_at DESC
    `;

    const users: AdminUserSummary[] = (
      rows as Array<{
        id: string;
        display_name: string;
        is_active: boolean;
        created_at: string | Date;
        vehicle_count: number;
        record_count: number;
      }>
    ).map((row) => ({
      id: row.id,
      displayName: row.display_name,
      isActive: Boolean(row.is_active),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
      vehicleCount: Number(row.vehicle_count ?? 0),
      recordCount: Number(row.record_count ?? 0),
    }));

    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      adminKey?: unknown;
      displayName?: unknown;
    };

    const adminKey =
      getAdminKeyFromHeader(request) ||
      (typeof body.adminKey === "string" ? body.adminKey.trim() : "");

    if (!verifyAdminKey(adminKey)) {
      await delayMs(1000);
      return NextResponse.json(
        { error: "Geçersiz yönetici anahtarı" },
        { status: 401 }
      );
    }

    const displayName =
      typeof body.displayName === "string" ? body.displayName.trim() : "";

    if (displayName.length < 2 || displayName.length > 60) {
      return NextResponse.json(
        { error: "Kullanıcı adı 2 ile 60 karakter arasında olmalıdır." },
        { status: 400 }
      );
    }

    const sql = getDb();
    let accessCode = generateAccessCode(8);
    let insertedRow:
      | {
          id: string;
          display_name: string;
          is_active: boolean;
          created_at: string | Date;
        }
      | undefined;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const codeHash = hashAccessCode(accessCode);
      try {
        const rows = await sql`
          INSERT INTO users (display_name, code_hash, is_active)
          VALUES (${displayName}, ${codeHash}, TRUE)
          RETURNING id, display_name, is_active, created_at
        `;
        insertedRow = rows[0] as typeof insertedRow;
        break;
      } catch (err) {
        if (attempt === 2) throw err;
        accessCode = generateAccessCode(8);
      }
    }

    if (!insertedRow) {
      return NextResponse.json(
        { error: "Kullanıcı oluşturulamadı" },
        { status: 500 }
      );
    }

    const origin = getOriginFromRequest(request);
    const inviteUrl = `${origin}/?code=${encodeURIComponent(accessCode)}`;
    const whatsappText = `Merhaba ${displayName}, Km Başı yakıt takip uygulamasına tek tıkla giriş yapmak için bağlantıya dokunabilirsin:\n${inviteUrl}\n\nErişim Kodun: ${accessCode}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

    return NextResponse.json(
      {
        user: {
          id: insertedRow.id,
          displayName: insertedRow.display_name,
          isActive: Boolean(insertedRow.is_active),
          createdAt:
            insertedRow.created_at instanceof Date
              ? insertedRow.created_at.toISOString()
              : String(insertedRow.created_at),
          vehicleCount: 0,
          recordCount: 0,
        } satisfies AdminUserSummary,
        accessCode,
        inviteUrl,
        whatsappUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      adminKey?: unknown;
      userId?: unknown;
      isActive?: unknown;
    };

    const adminKey =
      getAdminKeyFromHeader(request) ||
      (typeof body.adminKey === "string" ? body.adminKey.trim() : "");

    if (!verifyAdminKey(adminKey)) {
      await delayMs(1000);
      return NextResponse.json(
        { error: "Geçersiz yönetici anahtarı" },
        { status: 401 }
      );
    }

    if (!isValidUuid(body.userId) || typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { error: "Geçerli bir kullanıcı kimliği ve aktiflik durumu gerekli." },
        { status: 400 }
      );
    }

    const sql = getDb();
    const rows = await sql`
      UPDATE users
      SET is_active = ${body.isActive}
      WHERE id = ${body.userId}
      RETURNING id, display_name, is_active, created_at
    `;

    const updated = rows[0] as
      | {
          id: string;
          display_name: string;
          is_active: boolean;
          created_at: string | Date;
        }
      | undefined;

    if (!updated) {
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        user: {
          id: updated.id,
          displayName: updated.display_name,
          isActive: Boolean(updated.is_active),
          createdAt:
            updated.created_at instanceof Date
              ? updated.created_at.toISOString()
              : String(updated.created_at),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
