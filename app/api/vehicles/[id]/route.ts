import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import {
  getDb,
  isValidUuid,
  mapVehicleRow,
  normalizeFuelType,
  type VehicleRow,
} from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Geçersiz araç kimliği" },
        { status: 400 }
      );
    }

    const sql = getDb();
    const existingRows = await sql`
      SELECT id, user_id, name, brand_model, fuel_type, tank_capacity, is_default, created_at
      FROM vehicles
      WHERE id = ${id} AND user_id = ${auth.userId}
      LIMIT 1
    `;
    const existing = existingRows[0] as VehicleRow | undefined;
    if (!existing) {
      return NextResponse.json(
        { error: "Araç bulunamadı" },
        { status: 404 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      name?: unknown;
      brandModel?: unknown;
      fuelType?: unknown;
      tankCapacity?: unknown;
      isDefault?: unknown;
    };

    const name =
      typeof body.name === "string" ? body.name.trim() : existing.name;
    if (name.length < 1 || name.length > 80) {
      return NextResponse.json(
        { error: "Araç adı 1 ile 80 karakter arasında olmalıdır." },
        { status: 400 }
      );
    }

    const brandModel =
      body.brandModel === undefined
        ? existing.brand_model
        : typeof body.brandModel === "string" &&
            body.brandModel.trim().length > 0
          ? body.brandModel.trim().slice(0, 100)
          : null;

    const fuelType =
      body.fuelType === undefined
        ? normalizeFuelType(existing.fuel_type)
        : normalizeFuelType(body.fuelType);

    let tankCapacity: number | null =
      existing.tank_capacity !== null ? Number(existing.tank_capacity) : null;
    if (body.tankCapacity !== undefined) {
      if (body.tankCapacity === null || body.tankCapacity === "") {
        tankCapacity = null;
      } else {
        const parsed = Number(body.tankCapacity);
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 999.9) {
          return NextResponse.json(
            { error: "Depo kapasitesi 0 ile 999,9 litre arasında olmalıdır." },
            { status: 400 }
          );
        }
        tankCapacity = Math.round(parsed * 10) / 10;
      }
    }

    const isDefault =
      typeof body.isDefault === "boolean"
        ? body.isDefault
        : Boolean(existing.is_default);

    if (isDefault) {
      await sql`
        UPDATE vehicles
        SET is_default = FALSE
        WHERE user_id = ${auth.userId} AND id <> ${id}
      `;
    }

    const updatedRows = await sql`
      UPDATE vehicles
      SET
        name = ${name},
        brand_model = ${brandModel},
        fuel_type = ${fuelType},
        tank_capacity = ${tankCapacity},
        is_default = ${isDefault}
      WHERE id = ${id} AND user_id = ${auth.userId}
      RETURNING id, user_id, name, brand_model, fuel_type, tank_capacity, is_default, created_at
    `;

    const vehicle = mapVehicleRow(updatedRows[0] as VehicleRow);
    return NextResponse.json({ vehicle }, { status: 200 });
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
        { error: "Geçersiz araç kimliği" },
        { status: 400 }
      );
    }

    const sql = getDb();

    // Silinecek araca ait fiş görsellerini Vercel Blob'dan da temizlemek için önceden al
    const blobRows = await sql`
      SELECT receipt_blob_url
      FROM fuel_records
      WHERE vehicle_id = ${id}
        AND user_id = ${auth.userId}
        AND receipt_blob_url IS NOT NULL
    `;

    const deletedRows = await sql`
      DELETE FROM vehicles
      WHERE id = ${id} AND user_id = ${auth.userId}
      RETURNING id, is_default
    `;

    const deleted = deletedRows[0] as
      | { id: string; is_default: boolean }
      | undefined;

    if (!deleted) {
      return NextResponse.json(
        { error: "Araç bulunamadı" },
        { status: 404 }
      );
    }

    // Varsayılan araç silindiyse kalan en eski aracı varsayılan yap
    if (deleted.is_default) {
      await sql`
        UPDATE vehicles
        SET is_default = TRUE
        WHERE id = (
          SELECT id FROM vehicles
          WHERE user_id = ${auth.userId}
          ORDER BY created_at ASC
          LIMIT 1
        )
        AND user_id = ${auth.userId}
      `;
    }

    const blobUrls = (blobRows as Array<{ receipt_blob_url: string | null }>)
      .map((r) => r.receipt_blob_url)
      .filter((u): u is string => Boolean(u));

    if (blobUrls.length > 0 && process.env.BLOB_READ_WRITE_TOKEN) {
      await del(blobUrls).catch((err) =>
        console.error("[Blob cleanup on vehicle delete]", err)
      );
    }

    return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
