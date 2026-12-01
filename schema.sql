-- Shalom Kerala Stores — PostgreSQL Cloud Sync Schema
-- Compatible with PostgreSQL 13+, Supabase, Neon, Render, and Railway.

CREATE TABLE IF NOT EXISTS shalom_orders (
    order_id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL DEFAULT '',
    customer_phone TEXT NOT NULL DEFAULT '',
    customer_address TEXT NOT NULL DEFAULT '',
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    payment_status TEXT NOT NULL DEFAULT 'PENDING',
    status TEXT NOT NULL DEFAULT 'PENDING',
    bill_no TEXT,
    reject_reason TEXT,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    rejected_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_shalom_orders_status ON shalom_orders (status);
CREATE INDEX IF NOT EXISTS idx_shalom_orders_phone ON shalom_orders (customer_phone);
CREATE INDEX IF NOT EXISTS idx_shalom_orders_submitted ON shalom_orders (submitted_at DESC);

CREATE TABLE IF NOT EXISTS shalom_bills (
    bill_no TEXT PRIMARY KEY,
    order_id TEXT,
    customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
    customer_phone TEXT NOT NULL DEFAULT '',
    customer_address TEXT NOT NULL DEFAULT '',
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    staff_name TEXT NOT NULL DEFAULT 'Admin',
    billed_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_shalom_bills_billed_at ON shalom_bills (billed_at DESC);
CREATE INDEX IF NOT EXISTS idx_shalom_bills_phone ON shalom_bills (customer_phone);

CREATE TABLE IF NOT EXISTS shalom_inventory (
    product_id TEXT PRIMARY KEY,
    code TEXT NOT NULL DEFAULT '',
    barcode TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'pcs',
    in_stock BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_shalom_inventory_category ON shalom_inventory (category);
CREATE INDEX IF NOT EXISTS idx_shalom_inventory_barcode ON shalom_inventory (barcode);

CREATE TABLE IF NOT EXISTS shalom_sync_logs (
    id BIGSERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OK',
    details TEXT,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
