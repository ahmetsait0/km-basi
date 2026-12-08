import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import {
  getDb,
  isValidUuid,
  mapFuelRecordRow,
  normalizeFuelType,
  type FuelRecordRow,
} from "@/lib/db";

function isAllowedReceiptBlobUrl(url: unknown, userId: string): url is string {
  if (typeof url !== "string" || url.trim().length === 0) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    // Sadece Vercel Blob alan adları ve kullanıcıya ait klasör yolu kabul edilir (IDOR koruması)
    const isVercelBlobHost =
      parsed.hostname.endsWith(".blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".private.blob.vercel-storage.com");
    const hasUserPrefix = parsed.pathname.includes(`/receipts/${userId}/`);
    return isVercelBlobHost && hasUserPrefix;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const vehicleId = searchParams.get("vehicleId");

    if (vehicleId && !isValidUuid(vehicleId)) {
      return NextResponse.json(
        { error: "Geçersiz araç kimliği" },
        { status: 400 }
      );
    }

    const sql = getDb();
    const rows = vehicleId
      ? await sql`
          SELECT
            id, user_id, vehicle_id, station_name, fuel_type, odometer,
            liters, unit_price, total_amount, is_full_tank, receipt_no,
            receipt_blob_url, filled_at, notes, created_at
          FROM fuel_records
          WHERE user_id = ${auth.userId} AND vehicle_id = ${vehicleId}
          ORDER BY odometer ASC, filled_at ASC
        `
      : await sql`
          SELECT
            id, user_id, vehicle_id, station_name, fuel_type, odometer,
            liters, unit_price, total_amount, is_full_tank, receipt_no,
            receipt_blob_url, filled_at, notes, created_at
          FROM fuel_records
          WHERE user_id = ${auth.userId}
          ORDER BY odometer ASC, filled_at ASC
        `;

    const records = (rows as FuelRecordRow[]).map(mapFuelRecordRow);
    return NextResponse.json({ records }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json().catch(() => ({}))) as {
      vehicleId?: unknown;
      stationName?: unknown;
      fuelType?: unknown;
      odometer?: unknown;
      liters?: unknown;
      unitPrice?: unknown;
      totalAmount?: unknown;
      isFullTank?: unknown;
      receiptNo?: unknown;
      receiptBlobUrl?: unknown;
      filledAt?: unknown;
      notes?: unknown;
    };

    if (!isValidUuid(body.vehicleId)) {
      return NextResponse.json(
        { error: "Lütfen geçerli bir araç seçin." },
        { status: 400 }
      );
    }

    const stationName =
      typeof body.stationName === "string" ? body.stationName.trim() : "";
    if (stationName.length < 1 || stationName.length > 120) {
      return NextResponse.json(
        { error: "İstasyon adı zorunludur (en fazla 120 karakter)." },
        { status: 400 }
      );
    }

    const fuelType = normalizeFuelType(body.fuelType ?? "Motorin");
    const odometer = Math.round(Number(body.odometer));
    const liters = Math.round(Number(body.liters) * 100) / 100;
    const unitPrice = Math.round(Number(body.unitPrice) * 100) / 100;
    const totalAmount = Math.round(Number(body.totalAmount) * 100) / 100;

    if (!Number.isInteger(odometer) || odometer <= 0 || odometer > 9999999) {
      return NextResponse.json(
        { error: "Geçerli bir kilometre (odometre) değeri girin." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(liters) || liters <= 0 || liters > 999999) {
      return NextResponse.json(
        { error: "Litre değeri sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice > 999999) {
      return NextResponse.json(
        { error: "Birim fiyat sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(totalAmount) ||
      totalAmount <= 0 ||
      totalAmount > 99999999
    ) {
      return NextResponse.json(
        { error: "Toplam tutar sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }

    const isFullTank =
      typeof body.isFullTank === "boolean" ? body.isFullTank : true;

    const filledAtDate =
      typeof body.filledAt === "string" ? new Date(body.filledAt) : new Date();
    if (Number.isNaN(filledAtDate.getTime())) {
      return NextResponse.json(
        { error: "Geçersiz dolum tarihi." },
        { status: 400 }
      );
    }

    const receiptNo =
      typeof body.receiptNo === "string" && body.receiptNo.trim().length > 0
        ? body.receiptNo.trim().slice(0, 80)
        : null;

    const notes =
      typeof body.notes === "string" && body.notes.trim().length > 0
        ? body.notes.trim().slice(0, 500)
        : null;

    let receiptBlobUrl: string | null = null;
    if (body.receiptBlobUrl !== undefined && body.receiptBlobUrl !== null && body.receiptBlobUrl !== "") {
      if (!isAllowedReceiptBlobUrl(body.receiptBlobUrl, auth.userId)) {
        return NextResponse.json(
          { error: "Geçersiz fiş görseli adresi." },
          { status: 400 }
        );
      }
      receiptBlobUrl = body.receiptBlobUrl;
    }

    const sql = getDb();

    // Seçilen vehicle_id değerinin gerçekten oturum açan kullanıcıya ait olduğunu doğrula
    const vehicleCheck = await sql`
      SELECT id
      FROM vehicles
      WHERE id = ${body.vehicleId} AND user_id = ${auth.userId}
      LIMIT 1
    `;

    if (vehicleCheck.length === 0) {
      return NextResponse.json(
        { error: "Seçilen araç hesabınıza ait değil veya bulunamadı." },
        { status: 403 }
      );
    }

    const inserted = await sql`
      INSERT INTO fuel_records (
        user_id,
        vehicle_id,
        station_name,
        fuel_type,
        odometer,
        liters,
        unit_price,
        total_amount,
        is_full_tank,
        receipt_no,
        receipt_blob_url,
        filled_at,
        notes
      )
      VALUES (
        ${auth.userId},
        ${body.vehicleId},
        ${stationName},
        ${fuelType},
        ${odometer},
        ${liters},
        ${unitPrice},
        ${totalAmount},
        ${isFullTank},
        ${receiptNo},
        ${receiptBlobUrl},
        ${filledAtDate.toISOString()},
        ${notes}
      )
      RETURNING
        id, user_id, vehicle_id, station_name, fuel_type, odometer,
        liters, unit_price, total_amount, is_full_tank, receipt_no,
        receipt_blob_url, filled_at, notes, created_at
    `;

    const record = mapFuelRecordRow(inserted[0] as FuelRecordRow);
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
