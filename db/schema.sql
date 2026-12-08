CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name TEXT NOT NULL,
  code_hash TEXT UNIQUE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand_model TEXT,
  fuel_type TEXT NOT NULL DEFAULT 'Motorin',
  tank_capacity NUMERIC(5,1),
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fuel_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  station_name TEXT NOT NULL,
  fuel_type TEXT NOT NULL,
  odometer INTEGER NOT NULL,
  liters NUMERIC(8,2) NOT NULL,
  unit_price NUMERIC(8,2) NOT NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  is_full_tank BOOLEAN NOT NULL DEFAULT TRUE,
  receipt_no TEXT,
  receipt_blob_url TEXT,
  filled_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_user ON vehicles(user_id);
CREATE INDEX IF NOT EXISTS idx_records_user_vehicle_odo ON fuel_records(user_id, vehicle_id, odometer ASC);
