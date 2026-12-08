import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import {
  getDb,
  isValidUuid,
  mapFuelRecordRow,
  normalizeFuelType,
  type FuelRecordRow,
} from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isAllowedReceiptBlobUrl(url: unknown, userId: string): url is string {
  if (typeof url !== "string" || url.trim().length === 0) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const isVercelBlobHost =
      parsed.hostname.endsWith(".blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".private.blob.vercel-storage.com");
    return isVercelBlobHost && parsed.pathname.includes(`/receipts/${userId}/`);
  } catch {
    return false;
  }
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
      SELECT
        id, user_id, vehicle_id, station_name, fuel_type, odometer,
        liters, unit_price, total_amount, is_full_tank, receipt_no,
        receipt_blob_url, filled_at, notes, created_at
      FROM fuel_records
      WHERE id = ${id} AND user_id = ${auth.userId}
      LIMIT 1
    `;

    const row = rows[0] as FuelRecordRow | undefined;
    if (!row) {
      return NextResponse.json(
        { error: "Kayıt bulunamadı" },
        { status: 404 }
      );
    }

    return NextResponse.json({ record: mapFuelRecordRow(row) }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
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
    const existingRows = await sql`
      SELECT
        id, user_id, vehicle_id, station_name, fuel_type, odometer,
        liters, unit_price, total_amount, is_full_tank, receipt_no,
        receipt_blob_url, filled_at, notes, created_at
      FROM fuel_records
      WHERE id = ${id} AND user_id = ${auth.userId}
      LIMIT 1
    `;

    const existing = existingRows[0] as FuelRecordRow | undefined;
    if (!existing) {
      return NextResponse.json(
        { error: "Kayıt bulunamadı" },
        { status: 404 }
      );
    }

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
      removeReceipt?: unknown;
      filledAt?: unknown;
      notes?: unknown;
    };

    const vehicleId =
      body.vehicleId !== undefined ? body.vehicleId : existing.vehicle_id;
    if (!isValidUuid(vehicleId)) {
      return NextResponse.json(
        { error: "Geçerli bir araç seçin." },
        { status: 400 }
      );
    }

    if (vehicleId !== existing.vehicle_id) {
      const ownsVehicle = await sql`
        SELECT id FROM vehicles
        WHERE id = ${vehicleId} AND user_id = ${auth.userId}
        LIMIT 1
      `;
      if (ownsVehicle.length === 0) {
        return NextResponse.json(
          { error: "Seçilen araç hesabınıza ait değil." },
          { status: 403 }
        );
      }
    }

    const stationName =
      typeof body.stationName === "string"
        ? body.stationName.trim()
        : existing.station_name;
    if (stationName.length < 1 || stationName.length > 120) {
      return NextResponse.json(
        { error: "İstasyon adı zorunludur." },
        { status: 400 }
      );
    }

    const fuelType =
      body.fuelType !== undefined
        ? normalizeFuelType(body.fuelType)
        : normalizeFuelType(existing.fuel_type);

    const odometer =
      body.odometer !== undefined
        ? Math.round(Number(body.odometer))
        : Number(existing.odometer);
    const liters =
      body.liters !== undefined
        ? Math.round(Number(body.liters) * 100) / 100
        : Number(existing.liters);
    const unitPrice =
      body.unitPrice !== undefined
        ? Math.round(Number(body.unitPrice) * 100) / 100
        : Number(existing.unit_price);
    const totalAmount =
      body.totalAmount !== undefined
        ? Math.round(Number(body.totalAmount) * 100) / 100
        : Number(existing.total_amount);

    if (!Number.isInteger(odometer) || odometer <= 0) {
      return NextResponse.json(
        { error: "Geçerli bir kilometre değeri girin." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(liters) || liters <= 0) {
      return NextResponse.json(
        { error: "Litre sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return NextResponse.json(
        { error: "Birim fiyat sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return NextResponse.json(
        { error: "Toplam tutar sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }

    const isFullTank =
      typeof body.isFullTank === "boolean"
        ? body.isFullTank
        : Boolean(existing.is_full_tank);

    const filledAtDate =
      typeof body.filledAt === "string"
        ? new Date(body.filledAt)
        : new Date(existing.filled_at);
    if (Number.isNaN(filledAtDate.getTime())) {
      return NextResponse.json(
        { error: "Geçersiz tarih formatı." },
        { status: 400 }
      );
    }

    const receiptNo =
      body.receiptNo === undefined
        ? existing.receipt_no
        : typeof body.receiptNo === "string" && body.receiptNo.trim().length > 0
          ? body.receiptNo.trim().slice(0, 80)
          : null;

    const notes =
      body.notes === undefined
        ? existing.notes
        : typeof body.notes === "string" && body.notes.trim().length > 0
          ? body.notes.trim().slice(0, 500)
          : null;

    let nextBlobUrl = existing.receipt_blob_url;
    let blobToDelete: string | null = null;

    if (body.removeReceipt === true) {
      blobToDelete = existing.receipt_blob_url;
      nextBlobUrl = null;
    } else if (
      typeof body.receiptBlobUrl === "string" &&
      body.receiptBlobUrl.trim().length > 0
    ) {
      if (!isAllowedReceiptBlobUrl(body.receiptBlobUrl, auth.userId)) {
        return NextResponse.json(
          { error: "Geçersiz fiş görseli adresi." },
          { status: 400 }
        );
      }
      if (
        existing.receipt_blob_url &&
        existing.receipt_blob_url !== body.receiptBlobUrl
      ) {
        blobToDelete = existing.receipt_blob_url;
      }
      nextBlobUrl = body.receiptBlobUrl;
    }

    const updatedRows = await sql`
      UPDATE fuel_records
      SET
        vehicle_id = ${vehicleId},
        station_name = ${stationName},
        fuel_type = ${fuelType},
        odometer = ${odometer},
        liters = ${liters},
        unit_price = ${unitPrice},
        total_amount = ${totalAmount},
        is_full_tank = ${isFullTank},
        receipt_no = ${receiptNo},
        receipt_blob_url = ${nextBlobUrl},
        filled_at = ${filledAtDate.toISOString()},
        notes = ${notes}
      WHERE id = ${id} AND user_id = ${auth.userId}
      RETURNING
        id, user_id, vehicle_id, station_name, fuel_type, odometer,
        liters, unit_price, total_amount, is_full_tank, receipt_no,
        receipt_blob_url, filled_at, notes, created_at
    `;

    if (blobToDelete && process.env.BLOB_READ_WRITE_TOKEN) {
      await del(blobToDelete).catch((err) =>
        console.error("[Blob cleanup on record patch]", err)
      );
    }

    const record = mapFuelRecordRow(updatedRows[0] as FuelRecordRow);
    return NextResponse.json({ record }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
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
    const deletedRows = await sql`
      DELETE FROM fuel_records
      WHERE id = ${id} AND user_id = ${auth.userId}
      RETURNING id, receipt_blob_url
    `;

    const deleted = deletedRows[0] as
      | { id: string; receipt_blob_url: string | null }
      | undefined;

    if (!deleted) {
      return NextResponse.json(
        { error: "Kayıt bulunamadı" },
        { status: 404 }
      );
    }

    // İlişkili fiş görselini Vercel Blob'dan temizle
    if (deleted.receipt_blob_url && process.env.BLOB_READ_WRITE_TOKEN) {
      await del(deleted.receipt_blob_url).catch((err) =>
        console.error("[Blob cleanup on record delete]", err)
      );
    }

    return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
