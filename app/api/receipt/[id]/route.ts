import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import { getDb, isValidUuid } from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Geçersiz kayıt kimliği" },
        { status: 400 }
      );
    }

    const sql = getDb();
    const rows = await sql`
      SELECT receipt_blob_url
      FROM fuel_records
      WHERE id = ${id} AND user_id = ${auth.userId}
      LIMIT 1
    `;

    const row = rows[0] as { receipt_blob_url: string | null } | undefined;
    if (!row || !row.receipt_blob_url) {
      return NextResponse.json(
        { error: "Bu kayda ait fiş görseli bulunamadı." },
        { status: 404 }
      );
    }

    const blobUrl = row.receipt_blob_url;

    // Hem private hem public Vercel Blob depolarıyla uyumlu güvenli proxy
    let blobResult = null;
    try {
      blobResult = await get(blobUrl, { access: "private" });
    } catch {
      blobResult = await get(blobUrl, { access: "public" });
    }

    if (!blobResult || blobResult.statusCode !== 200 || !blobResult.stream) {
      return NextResponse.json(
        { error: "Fiş görseli depodan alınamadı." },
        { status: 404 }
      );
    }

    return new NextResponse(blobResult.stream, {
      status: 200,
      headers: {
        "Content-Type": blobResult.blob.contentType || "image/jpeg",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
