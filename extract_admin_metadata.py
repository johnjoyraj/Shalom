#!/usr/bin/env python3
"""
Shalom Kerala Stores - Admin Metadata Extractor (Read-Only on SHALOM.xlsx)
Generates js/admin-cost-data.js ONLY for Admin pages (dashboard.html, inventory.html).
Never loaded on index.html (customer storefront) or billing.html (counter sales).
"""
import json
import re
import openpyxl

EXCEL_PATH = "E:/MYWORKSPACE/SHALOM/SHALOM.xlsx"
PRODUCTS_JSON = "E:/MYWORKSPACE/SHALOM/js/products_extracted.json"
OUTPUT_JS = "E:/MYWORKSPACE/SHALOM/js/admin-cost-data.js"


def parse_number(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = re.sub(r"[^\d.\-]", "", str(val).strip())
    if not s or s in (".", "-", "-."):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def main():
    wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
    with open(PRODUCTS_JSON, encoding="utf-8") as f:
        products = json.load(f)

    # 1. Inventory_Master -> Cost & HSN metadata
    ws_inv = wb["Inventory_Master"]
    inv_rows = list(ws_inv.iter_rows(values_only=True))
    by_code = {}
    by_name = {}
    for r in inv_rows[1:]:
        if not r or not r[0]:
            continue
        code = str(r[3]).strip() if r[3] is not None else ""
        name = str(r[0]).strip().upper()
        if code:
            by_code[code] = r
        by_name[name] = r

    cost_map = {}
    for p in products:
        pid = p.get("id")
        code = str(p.get("code") or "").strip()
        name = str(p.get("name") or "").strip().upper()
        row = by_code.get(code) or by_name.get(name)
        if not row:
            cost_map[pid] = {
                "purchasePrice": None,
                "purchaseTaxInclusive": "Exclusive",
                "salesTaxInclusive": "Exclusive",
                "hsnCode": "",
                "lowStockAlert": 5,
                "gstRate": float(p.get("gstRate") or 0),
            }
            continue

        raw_pp = parse_number(row[8])
        pp = round(raw_pp, 2) if (raw_pp is not None and raw_pp > 0) else None
        gst_rate = parse_number(row[5])
        low_alert = parse_number(row[12])
        hsn = str(row[4]).strip() if row[4] is not None else ""
        sales_tax_inc = str(row[7]).strip() if row[7] else "Exclusive"
        purch_tax_inc = str(row[9]).strip() if row[9] else "Exclusive"

        cost_map[pid] = {
            "purchasePrice": pp,
            "purchaseTaxInclusive": purch_tax_inc,
            "salesTaxInclusive": sales_tax_inc,
            "hsnCode": hsn,
            "lowStockAlert": int(low_alert) if low_alert is not None else 5,
            "gstRate": float(gst_rate) if gst_rate is not None else float(p.get("gstRate") or 0),
        }

    # 2. Parties_Directory -> Deduplicated directory
    ws_parties = wb["Parties_Directory"]
    party_rows = list(ws_parties.iter_rows(values_only=True))
    seen_parties = {}
    for idx, r in enumerate(party_rows[1:], start=1):
        if not r or not r[0]:
            continue
        name = str(r[0]).strip()
        mobile = re.sub(r"\D", "", str(r[1] or ""))[-10:] if r[1] else ""
        mode = str(r[2] or "Customer").strip()
        ptype = "Supplier" if "supp" in mode.lower() or "vend" in mode.lower() else "Customer"
        bal = parse_number(r[3]) or 0.0
        dedup_key = f"{ptype}:{mobile or name.lower()}"
        if dedup_key not in seen_parties:
            seen_parties[dedup_key] = {
                "id": f"dir-{idx}",
                "name": name,
                "mobile": mobile,
                "type": ptype,
                "location": "Gorakhpur",
                "openingBalance": round(bal, 2),
                "pendingAmount": round(bal, 2),
                "source": "SHALOM.xlsx",
            }

    parties_list = list(seen_parties.values())

    # 3. Purchases_Vendors -> Historical purchase entries (if populated)
    ws_pur = wb["Purchases_Vendors"]
    pur_rows = list(ws_pur.iter_rows(values_only=True))
    excel_purchases = []
    for idx, r in enumerate(pur_rows[1:], start=1):
        if not r or not r[0] or not r[2]:
            continue
        qty = parse_number(r[5]) or 0
        unit_price = parse_number(r[6]) or 0
        total_amt = parse_number(r[9]) or 0
        if total_amt <= 0 and qty <= 0:
            continue
        excel_purchases.append({
            "id": f"EXCEL-PO-{idx}",
            "billNo": str(r[0]).strip(),
            "date": str(r[1]).strip()[:10] if r[1] else "",
            "vendorName": str(r[2]).strip(),
            "description": str(r[3] or "").strip(),
            "hsn": str(r[4] or "").strip(),
            "quantity": qty,
            "unitPurchasePrice": unit_price,
            "taxableValue": parse_number(r[7]) or 0,
            "gstRate": parse_number(r[8]) or 0,
            "totalAmount": total_amt,
            "paymentStatus": str(r[10] or "Paid").strip(),
            "itc": parse_number(r[11]) or 0,
            "source": "SHALOM.xlsx",
        })

    with open(OUTPUT_JS, "w", encoding="utf-8") as out:
        out.write("// Auto-generated Admin-Only Cost, HSN, Parties & Purchase Baseline Data\n")
        out.write("// DO NOT load this file on index.html or billing.html\n")
        out.write(f"const SHALOM_ADMIN_COST_MAP = {json.dumps(cost_map, ensure_ascii=False)};\n")
        out.write(f"const SHALOM_PARTIES_DIRECTORY = {json.dumps(parties_list, ensure_ascii=False)};\n")
        out.write(f"const SHALOM_EXCEL_PURCHASES = {json.dumps(excel_purchases, ensure_ascii=False)};\n")

    print(f"Generated {OUTPUT_JS}: {len(cost_map)} cost entries, {len(parties_list)} parties, {len(excel_purchases)} Excel purchases.")


if __name__ == "__main__":
    main()
