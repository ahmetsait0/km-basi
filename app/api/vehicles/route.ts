import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import {
  getDb,
  mapVehicleRow,
  normalizeFuelType,
  type VehicleRow,
} from "@/lib/db";

export async function GET() {
  try {
    const auth = await requireAuth();
    const sql = getDb();

    const rows = await sql`
      SELECT id, user_id, name, brand_model, fuel_type, tank_capacity, is_default, created_at
      FROM vehicles
      WHERE user_id = ${auth.userId}
      ORDER BY is_default DESC, created_at ASC
    `;

    const vehicles = (rows as VehicleRow[]).map(mapVehicleRow);
    return NextResponse.json({ vehicles }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json().catch(() => ({}))) as {
      name?: unknown;
      brandModel?: unknown;
      fuelType?: unknown;
      tankCapacity?: unknown;
      isDefault?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 80) {
      return NextResponse.json(
        { error: "Araç adı 1 ile 80 karakter arasında olmalıdır." },
        { status: 400 }
      );
    }

    const brandModel =
      typeof body.brandModel === "string" && body.brandModel.trim().length > 0
        ? body.brandModel.trim().slice(0, 100)
        : null;

    const fuelType = normalizeFuelType(body.fuelType ?? "Motorin");

    let tankCapacity: number | null = null;
    if (
      body.tankCapacity !== null &&
      body.tankCapacity !== undefined &&
      body.tankCapacity !== ""
    ) {
      const parsed = Number(body.tankCapacity);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 999.9) {
        return NextResponse.json(
          { error: "Depo kapasitesi 0 ile 999,9 litre arasında olmalıdır." },
          { status: 400 }
        );
      }
      tankCapacity = Math.round(parsed * 10) / 10;
    }

    const sql = getDb();
    const existingCountRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM vehicles
      WHERE user_id = ${auth.userId}
    `;
    const existingCount = Number(
      (existingCountRows[0] as { cnt?: number } | undefined)?.cnt ?? 0
    );

    const shouldBeDefault = existingCount === 0 || body.isDefault === true;

    if (shouldBeDefault && existingCount > 0) {
      await sql`
        UPDATE vehicles
        SET is_default = FALSE
        WHERE user_id = ${auth.userId}
      `;
    }

    const inserted = await sql`
      INSERT INTO vehicles (user_id, name, brand_model, fuel_type, tank_capacity, is_default)
      VALUES (${auth.userId}, ${name}, ${brandModel}, ${fuelType}, ${tankCapacity}, ${shouldBeDefault})
      RETURNING id, user_id, name, brand_model, fuel_type, tank_capacity, is_default, created_at
    `;

    const vehicle = mapVehicleRow(inserted[0] as VehicleRow);
    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
