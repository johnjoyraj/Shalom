#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Shalom Kerala Stores — PostgreSQL Cloud Sync Engine
Provides connection management, schema initialization, and upsert/query operations
for orders, POS bills, and inventory using psycopg (v3) or psycopg2.
"""

import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, "postgres_config.json")
SCHEMA_FILE = os.path.join(BASE_DIR, "schema.sql")

_PG_DRIVER = None
_PG_MODULE = None

try:
    import psycopg  # type: ignore
    _PG_DRIVER = "psycopg3"
    _PG_MODULE = psycopg
except ImportError:
    try:
        import psycopg2  # type: ignore
        import psycopg2.extras  # type: ignore
        _PG_DRIVER = "psycopg2"
        _PG_MODULE = psycopg2
    except ImportError:
        _PG_DRIVER = None
        _PG_MODULE = None


def _to_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(val) if val is not None and val != "" else default
    except (TypeError, ValueError):
        return default


def _parse_iso_or_now(val: Any) -> str:
    if isinstance(val, str) and val.strip():
        return val.strip()
    return datetime.now(timezone.utc).isoformat()


class PostgresSyncManager:
    """Thread-safe PostgreSQL cloud synchronization manager."""

    def __init__(self) -> None:
        self.last_sync_at: Optional[str] = None
        self.last_error: Optional[str] = None

    def get_database_url(self) -> str:
        env_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
        if env_url:
            return env_url.strip()

        if os.path.isfile(CONFIG_FILE):
            try:
                with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
                    if cfg.get("database_url"):
                        return str(cfg["database_url"]).strip()
            except Exception:
                pass

        # Support standard libpq env vars
        host = os.environ.get("PGHOST")
        db = os.environ.get("PGDATABASE")
        user = os.environ.get("PGUSER")
        password = os.environ.get("PGPASSWORD", "")
        port = os.environ.get("PGPORT", "5432")
        if host and db and user:
            return f"postgresql://{user}:{password}@{host}:{port}/{db}"

        return ""

    def save_config(self, database_url: str) -> Dict[str, Any]:
        clean_url = (database_url or "").strip()
        if not clean_url:
            return {"success": False, "error": "database_url cannot be empty"}

        with open(CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "database_url": clean_url,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
                f,
                indent=2,
            )

        ok, msg = self.init_schema(clean_url)
        return {"success": ok, "message": msg, "driver": _PG_DRIVER}

    def _connect(self, database_url: Optional[str] = None):
        if not _PG_MODULE:
            raise RuntimeError(
                "No PostgreSQL Python driver installed. Run: pip install psycopg[binary]"
            )
        url = (database_url or self.get_database_url()).strip()
        if not url:
            raise RuntimeError(
                "PostgreSQL DATABASE_URL is not configured. Set DATABASE_URL or configure it in Cloud Settings."
            )
        return _PG_MODULE.connect(url)

    def init_schema(self, database_url: Optional[str] = None) -> Tuple[bool, str]:
        if not os.path.isfile(SCHEMA_FILE):
            return False, "schema.sql not found"
        try:
            with open(SCHEMA_FILE, "r", encoding="utf-8") as f:
                ddl = f.read()
            with self._connect(database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute(ddl)
                conn.commit()
            self.last_error = None
            self.last_sync_at = datetime.now(timezone.utc).isoformat()
            return True, "PostgreSQL connected and schema initialized"
        except Exception as e:
            self.last_error = str(e)
            return False, str(e)

    def get_status(self) -> Dict[str, Any]:
        url = self.get_database_url()
        configured = bool(url)
        masked_url = ""
        if configured:
            # Mask password in URL for safe display
            if "@" in url and "://" in url:
                scheme_part, rest = url.split("://", 1)
                creds, host_part = rest.split("@", 1)
                user_only = creds.split(":", 1)[0]
                masked_url = f"{scheme_part}://{user_only}:****@{host_part}"
            else:
                masked_url = "configured"

        status: Dict[str, Any] = {
            "driver": _PG_DRIVER,
            "driver_installed": _PG_DRIVER is not None,
            "configured": configured,
            "database_url_masked": masked_url,
            "connected": False,
            "counts": {"orders": 0, "bills": 0, "inventory": 0},
            "last_sync_at": self.last_sync_at,
            "error": self.last_error,
        }

        if not configured or not _PG_MODULE:
            return status

        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
                    status["connected"] = True
                    for tbl, key in [
                        ("shalom_orders", "orders"),
                        ("shalom_bills", "bills"),
                        ("shalom_inventory", "inventory"),
                    ]:
                        cur.execute(
                            "SELECT to_regclass(%s)",
                            (tbl,),
                        )
                        if cur.fetchone()[0] is not None:
                            cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                            status["counts"][key] = int(cur.fetchone()[0])
            status["error"] = None
            self.last_error = None
        except Exception as e:
            status["connected"] = False
            status["error"] = str(e)
            self.last_error = str(e)

        return status

    def _log_sync(self, cur, entity_type: str, entity_id: str, action: str, details: str = "") -> None:
        cur.execute(
            """
            INSERT INTO shalom_sync_logs (entity_type, entity_id, action, status, details)
            VALUES (%s, %s, %s, 'OK', %s)
            """,
            (entity_type, entity_id, action, details[:500]),
        )

    def upsert_order(self, order: Dict[str, Any]) -> Dict[str, Any]:
        order_id = str(order.get("orderId") or order.get("order_id") or "").strip()
        if not order_id:
            return {"success": False, "error": "Missing orderId"}

        items = order.get("items") or []
        customer = order.get("customer") if isinstance(order.get("customer"), dict) else {}
        cust_name = str(order.get("customerName") or customer.get("name") or "")
        cust_phone = str(order.get("customerPhone") or customer.get("phone") or "")
        cust_addr = str(order.get("customerAddress") or customer.get("address") or "")
        total = _to_float(order.get("total") or order.get("totalAmount") or order.get("grandTotal"))
        pay_method = str(order.get("paymentMethod") or "UPI")
        pay_status = str(order.get("paymentStatus") or "PENDING")
        status = str(order.get("status") or "PENDING")
        bill_no = order.get("billNo")
        submitted_at = _parse_iso_or_now(order.get("submittedAt"))

        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO shalom_orders (
                        order_id, customer_name, customer_phone, customer_address,
                        items, total_amount, payment_method, payment_status,
                        status, bill_no, submitted_at, updated_at, raw_data
                    )
                    VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s::timestamptz, NOW(), %s::jsonb)
                    ON CONFLICT (order_id) DO UPDATE SET
                        customer_name = EXCLUDED.customer_name,
                        customer_phone = EXCLUDED.customer_phone,
                        customer_address = EXCLUDED.customer_address,
                        items = EXCLUDED.items,
                        total_amount = EXCLUDED.total_amount,
                        payment_method = EXCLUDED.payment_method,
                        payment_status = EXCLUDED.payment_status,
                        status = EXCLUDED.status,
                        bill_no = COALESCE(EXCLUDED.bill_no, shalom_orders.bill_no),
                        updated_at = NOW(),
                        raw_data = EXCLUDED.raw_data
                    """,
                    (
                        order_id,
                        cust_name,
                        cust_phone,
                        cust_addr,
                        json.dumps(items, ensure_ascii=False),
                        total,
                        pay_method,
                        pay_status,
                        status,
                        bill_no,
                        submitted_at,
                        json.dumps(order, ensure_ascii=False),
                    ),
                )
                self._log_sync(cur, "order", order_id, "UPSERT")
            conn.commit()
        self.last_sync_at = datetime.now(timezone.utc).isoformat()
        return {"success": True, "orderId": order_id}

    def confirm_order(
        self, order_id: str, bill_no: str, bill_record: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        clean_id = str(order_id or "").strip()
        if not clean_id:
            return {"success": False, "error": "Missing orderId"}

        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE shalom_orders
                    SET status = 'CONFIRMED',
                        bill_no = %s,
                        confirmed_at = NOW(),
                        updated_at = NOW()
                    WHERE order_id = %s
                    """,
                    (bill_no, clean_id),
                )
                self._log_sync(cur, "order", clean_id, "CONFIRM", f"bill={bill_no}")
            conn.commit()

        if bill_record:
            self.upsert_bill(bill_record)

        self.last_sync_at = datetime.now(timezone.utc).isoformat()
        return {"success": True, "orderId": clean_id, "billNo": bill_no}

    def reject_order(self, order_id: str, reason: str = "") -> Dict[str, Any]:
        clean_id = str(order_id or "").strip()
        if not clean_id:
            return {"success": False, "error": "Missing orderId"}

        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE shalom_orders
                    SET status = 'REJECTED',
                        reject_reason = %s,
                        rejected_at = NOW(),
                        updated_at = NOW()
                    WHERE order_id = %s
                    """,
                    (reason, clean_id),
                )
                self._log_sync(cur, "order", clean_id, "REJECT", reason)
            conn.commit()
        self.last_sync_at = datetime.now(timezone.utc).isoformat()
        return {"success": True, "orderId": clean_id}

    def upsert_bill(self, bill: Dict[str, Any]) -> Dict[str, Any]:
        bill_no = str(bill.get("billNo") or bill.get("bill_no") or "").strip()
        if not bill_no:
            return {"success": False, "error": "Missing billNo"}

        items = bill.get("items") or []
        cust_name = str(bill.get("customerName") or "Walk-in Customer")
        cust_phone = str(bill.get("customerPhone") or "")
        cust_addr = str(bill.get("customerAddress") or "")
        subtotal = _to_float(bill.get("subtotal"))
        tax_amount = _to_float(bill.get("taxAmount") or bill.get("gstAmount"))
        discount = _to_float(bill.get("discount") or bill.get("discountAmount"))
        total = _to_float(bill.get("grandTotal") or bill.get("total"))
        pay_method = str(bill.get("paymentMethod") or "Cash")
        staff_name = str(bill.get("staffName") or "Admin")
        billed_at = _parse_iso_or_now(bill.get("timestamp") or bill.get("date"))
        order_id = bill.get("orderId")

        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO shalom_bills (
                        bill_no, order_id, customer_name, customer_phone, customer_address,
                        items, subtotal, tax_amount, discount_amount, total_amount,
                        payment_method, staff_name, billed_at, updated_at, raw_data
                    )
                    VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s::timestamptz, NOW(), %s::jsonb)
                    ON CONFLICT (bill_no) DO UPDATE SET
                        order_id = COALESCE(EXCLUDED.order_id, shalom_bills.order_id),
                        customer_name = EXCLUDED.customer_name,
                        customer_phone = EXCLUDED.customer_phone,
                        customer_address = EXCLUDED.customer_address,
                        items = EXCLUDED.items,
                        subtotal = EXCLUDED.subtotal,
                        tax_amount = EXCLUDED.tax_amount,
                        discount_amount = EXCLUDED.discount_amount,
                        total_amount = EXCLUDED.total_amount,
                        payment_method = EXCLUDED.payment_method,
                        staff_name = EXCLUDED.staff_name,
                        updated_at = NOW(),
                        raw_data = EXCLUDED.raw_data
                    """,
                    (
                        bill_no,
                        order_id,
                        cust_name,
                        cust_phone,
                        cust_addr,
                        json.dumps(items, ensure_ascii=False),
                        subtotal,
                        tax_amount,
                        discount,
                        total,
                        pay_method,
                        staff_name,
                        billed_at,
                        json.dumps(bill, ensure_ascii=False),
                    ),
                )
                self._log_sync(cur, "bill", bill_no, "UPSERT")
            conn.commit()
        self.last_sync_at = datetime.now(timezone.utc).isoformat()
        return {"success": True, "billNo": bill_no}

    def upsert_inventory_batch(self, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        count = 0
        with self._connect() as conn:
            with conn.cursor() as cur:
                for item in items:
                    pid = str(item.get("id") or item.get("productId") or "").strip()
                    if not pid:
                        continue
                    stock_qty = _to_float(item.get("stock"))
                    in_stock = bool(item.get("inStock", stock_qty > 0))
                    cur.execute(
                        """
                        INSERT INTO shalom_inventory (
                            product_id, code, barcode, name, category,
                            price, cost_price, stock, unit, in_stock, updated_at, raw_data
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), %s::jsonb)
                        ON CONFLICT (product_id) DO UPDATE SET
                            code = EXCLUDED.code,
                            barcode = EXCLUDED.barcode,
                            name = EXCLUDED.name,
                            category = EXCLUDED.category,
                            price = EXCLUDED.price,
                            cost_price = EXCLUDED.cost_price,
                            stock = EXCLUDED.stock,
                            unit = EXCLUDED.unit,
                            in_stock = EXCLUDED.in_stock,
                            updated_at = NOW(),
                            raw_data = EXCLUDED.raw_data
                        """,
                        (
                            pid,
                            str(item.get("code") or ""),
                            str(item.get("barcode") or ""),
                            str(item.get("name") or ""),
                            str(item.get("category") or ""),
                            _to_float(item.get("price")),
                            _to_float(item.get("costPrice") or item.get("cost")),
                            stock_qty,
                            str(item.get("unit") or "pcs"),
                            in_stock,
                            json.dumps(item, ensure_ascii=False),
                        ),
                    )
                    count += 1
                self._log_sync(cur, "inventory", f"batch:{count}", "UPSERT")
            conn.commit()
        self.last_sync_at = datetime.now(timezone.utc).isoformat()
        return {"success": True, "syncedCount": count}

    def get_orders(self, limit: int = 200) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT raw_data FROM shalom_orders
                    ORDER BY submitted_at DESC NULLS LAST
                    LIMIT %s
                    """,
                    (limit,),
                )
                return [row[0] if isinstance(row[0], dict) else json.loads(row[0]) for row in cur.fetchall()]

    def get_bills(self, limit: int = 200) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT raw_data FROM shalom_bills
                    ORDER BY billed_at DESC NULLS LAST
                    LIMIT %s
                    """,
                    (limit,),
                )
                return [row[0] if isinstance(row[0], dict) else json.loads(row[0]) for row in cur.fetchall()]

    def get_inventory(self, limit: int = 1000) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT raw_data FROM shalom_inventory
                    ORDER BY updated_at DESC
                    LIMIT %s
                    """,
                    (limit,),
                )
                return [row[0] if isinstance(row[0], dict) else json.loads(row[0]) for row in cur.fetchall()]

    def sync_all(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        orders = payload.get("orders") or []
        bills = payload.get("bills") or []
        inventory = payload.get("inventory") or []

        o_count = 0
        b_count = 0
        for o in orders:
            if self.upsert_order(o).get("success"):
                o_count += 1
        for b in bills:
            if self.upsert_bill(b).get("success"):
                b_count += 1
        inv_res = self.upsert_inventory_batch(inventory) if inventory else {"syncedCount": 0}

        return {
            "success": True,
            "ordersSynced": o_count,
            "billsSynced": b_count,
            "inventorySynced": inv_res.get("syncedCount", 0),
            "syncedAt": self.last_sync_at,
        }


pg_sync = PostgresSyncManager()
