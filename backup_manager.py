#!/usr/bin/env python3
"""Shalom Connect — Automated Weekly Database Backup & Gmail Bridge Notifier.

Reuses the Shalom Marriage Connect Gmail Apps Script Bridge protocol
(GMAIL_BRIDGE_URL + GMAIL_BRIDGE_SECRET with action='quota'/'send',
idempotencyKey deduplication, and exponential-backoff retries).

Scheduled every Sunday at 11:00 PM IST (Asia/Kolkata).
"""

import argparse
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
BACKUP_DIR = BASE_DIR / "backups"
PRODUCTS_JS = BASE_DIR / "js" / "products.js"
PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "adonaibroadcast-11095")
DB_URL = os.environ.get("FIREBASE_DB_URL", f"https://{PROJECT_ID}.firebaseio.com")
ADMIN_EMAIL = os.environ.get("BACKUP_NOTIFY_EMAIL", "johnjoyraj@gmail.com")
RETENTION_COUNT = 12
IST = timezone(timedelta(hours=5, minutes=30))
SENSITIVE_KEY_RE = re.compile(r"(password|pin|otp|secret|token|apikey|api_key|private_key)", re.I)


def redact_secrets(obj):
    if isinstance(obj, dict):
        cleaned = {}
        for k, v in obj.items():
            if SENSITIVE_KEY_RE.search(str(k)):
                cleaned[k] = "[REDACTED]"
            else:
                cleaned[k] = redact_secrets(v)
        return cleaned
    if isinstance(obj, list):
        return [redact_secrets(x) for x in obj]
    return obj


def get_google_access_token_from_sa(sa_json: str) -> str:
    try:
        from google.oauth2 import service_account
        from google.auth.transport.requests import Request
    except ImportError as exc:
        raise RuntimeError("google-auth package required when FIREBASE_SERVICE_ACCOUNT is set") from exc
    info = json.loads(sa_json)
    creds = service_account.Credentials.from_service_account_info(
        info,
        scopes=[
            "https://www.googleapis.com/auth/firebase.database",
            "https://www.googleapis.com/auth/userinfo.email",
        ],
    )
    creds.refresh(Request())
    return creds.token


def get_rtdb_token() -> str:
    sa_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
    if sa_json:
        return get_google_access_token_from_sa(sa_json)
    return os.environ.get("FIREBASE_AUTH_TOKEN", "").strip()


def fetch_rtdb_node(node: str = "/") -> dict:
    token = get_rtdb_token()
    clean_node = "/" + node.strip("/") if node.strip("/") else ""
    if token:
        url = f"{DB_URL}{clean_node}.json?access_token={token}"
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8")) or {}

    target = clean_node or "/"
    cmd = ["cmd", "/c", "firebase", "database:get", target, "--project", PROJECT_ID] if os.name == "nt" else ["firebase", "database:get", target, "--project", PROJECT_ID]
    proc = subprocess.run(cmd, cwd=str(BASE_DIR), capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(f"Firebase CLI fetch failed: {proc.stderr.strip() or proc.stdout.strip()}")
    return json.loads(proc.stdout) or {}


def write_rtdb_backup_metadata(backup_id: str, metadata: dict) -> None:
    token = get_rtdb_token()
    if token:
        url = f"{DB_URL}/system_backups/{backup_id}.json?access_token={token}"
        data = json.dumps(metadata).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="PUT", headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30):
            return

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    tmp_file = BACKUP_DIR / f"_meta_{backup_id}.json"
    tmp_file.write_text(json.dumps(metadata, ensure_ascii=False), encoding="utf-8")
    try:
        cmd = ["cmd", "/c", "firebase", "database:set", f"/system_backups/{backup_id}", str(tmp_file), "--force", "--project", PROJECT_ID] if os.name == "nt" else ["firebase", "database:set", f"/system_backups/{backup_id}", str(tmp_file), "--force", "--project", PROJECT_ID]
        subprocess.run(cmd, cwd=str(BASE_DIR), capture_output=True, text=True, timeout=60, check=True)
    finally:
        if tmp_file.exists():
            tmp_file.unlink()


def extract_catalog_snapshot() -> dict:
    if not PRODUCTS_JS.exists():
        return {"categories": [], "products": []}
    text = PRODUCTS_JS.read_text(encoding="utf-8")
    cats_m = re.search(r"const SHALOM_CATEGORIES\s*=\s*(\[[\s\S]*?\]);", text)
    prods_m = re.search(r"const SHALOM_PRODUCTS\s*=\s*(\[[\s\S]*?\]);", text)
    return {
        "categories": json.loads(cats_m.group(1)) if cats_m else [],
        "products": json.loads(prods_m.group(1)) if prods_m else [],
    }


def verify_zip_backup(zip_path: Path) -> dict:
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"ZIP integrity check failed on member: {bad}")
        names = set(zf.namelist())
        if "manifest.json" not in names or "database_backup.json" not in names:
            raise RuntimeError("ZIP archive missing required backup payload files")
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        json.loads(zf.read("database_backup.json").decode("utf-8"))
    return manifest


def enforce_retention(keep: int = RETENTION_COUNT) -> list:
    if not BACKUP_DIR.exists():
        return []
    zips = sorted(BACKUP_DIR.glob("ShalomConnect_Backup_*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
    removed = []
    for old_zip in zips[keep:]:
        old_zip.unlink()
        removed.append(old_zip.name)
    return removed


def resolve_bridge_credentials() -> tuple[str, str]:
    url = os.environ.get("GMAIL_BRIDGE_URL", "").strip()
    secret = os.environ.get("GMAIL_BRIDGE_SECRET", "").strip()
    if url and secret:
        return url, secret
    # Optional fallback: read admin-only /system_config/gmail_bridge from RTDB if configured
    try:
        cfg = fetch_rtdb_node("/system_config/gmail_bridge")
        if isinstance(cfg, dict):
            url = url or str(cfg.get("url", "")).strip()
            secret = secret or str(cfg.get("secret", "")).strip()
    except Exception:
        pass
    return url, secret


def post_gmail_bridge(payload: dict) -> dict:
    bridge_url, bridge_secret = resolve_bridge_credentials()
    if not bridge_url or not bridge_secret:
        return {"ok": False, "error": "GMAIL_BRIDGE_URL or GMAIL_BRIDGE_SECRET is not configured."}
    body = json.dumps({**payload, "secret": bridge_secret}).encode("utf-8")
    req = urllib.request.Request(
        bridge_url,
        data=body,
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw_text = resp.read().decode("utf-8")
    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError:
        return {"ok": False, "error": f"Gmail bridge returned non-JSON: {raw_text[:120]}"}
    return parsed


def check_gmail_bridge_quota() -> dict:
    try:
        res = post_gmail_bridge({"action": "quota"})
        return res
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def send_via_gmail_bridge_with_retry(to: str, subject: str, html_body: str, idempotency_key: str, max_attempts: int = 3) -> dict:
    last_res = {"ok": False, "error": "Not attempted"}
    for attempt in range(1, max_attempts + 1):
        try:
            res = post_gmail_bridge({
                "action": "send",
                "to": to,
                "subject": subject,
                "html": html_body,
                "idempotencyKey": idempotency_key,
            })
            if res.get("ok"):
                return {**res, "attempts": attempt}
            last_res = res
        except Exception as exc:
            last_res = {"ok": False, "error": str(exc)}
        if attempt < max_attempts:
            time.sleep(2 * attempt)
    return {**last_res, "attempts": max_attempts}


def render_backup_email_html(metadata: dict, is_failure: bool = False, error_msg: str = "") -> str:
    esc = html.escape
    status_color = "#dc2626" if is_failure else "#059669"
    status_label = "FAILED" if is_failure else "SUCCESS — VERIFIED"
    size_kb = round(Number(metadata.get("sizeBytes", 0)) / 1024, 2) if False else round(float(metadata.get("sizeBytes", 0)) / 1024, 2)
    counts = metadata.get("counts", {})
    download_link = metadata.get("downloadUrl") or "https://store.shalomconnect.in/dashboard.html"
    counts_html = (
        f"Products: <b>{counts.get('products', 0)}</b> &bull; "
        f"Stock Records: <b>{counts.get('stockRecords', 0)}</b> &bull; "
        f"Bills: <b>{counts.get('bills', 0)}</b> &bull; "
        f"Purchases: <b>{counts.get('purchases', 0)}</b> &bull; "
        f"Customers: <b>{counts.get('customers', 0)}</b> &bull; "
        f"Suppliers: <b>{counts.get('suppliers', 0)}</b>"
    )
    return f"""
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;border:1px solid #e2e8f0;border-radius:10px;">
      <h2 style="margin:0 0 8px;color:#0c3c2e;">Shalom Connect — Weekly Database Backup</h2>
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:{status_color};color:#fff;font-size:12px;font-weight:bold;margin-bottom:14px;">
        {esc(status_label)}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;background:#fff;border:1px solid #e2e8f0;">
        <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#475569;">Backup Date &amp; Time (IST)</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">{esc(str(metadata.get('istTimestamp', '')))}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#475569;">Backup File Name</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">{esc(str(metadata.get('filename', 'N/A')))}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#475569;">File Size</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">{size_kb} KB</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#475569;">Verification Status</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">{esc(str(metadata.get('verificationStatus', 'PENDING')))}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#475569;">Database Contents</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">{counts_html}</td></tr>
        {f'<tr><td style="padding:8px;color:#b91c1c;">Error Details</td><td style="padding:8px;color:#b91c1c;">{esc(error_msg)}</td></tr>' if is_failure else ''}
      </table>
      <div style="margin-top:16px;">
        <a href="{esc(download_link)}" style="display:inline-block;padding:10px 16px;background:#0c3c2e;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;font-weight:bold;">
          Open Admin Backup &amp; Download Center
        </a>
      </div>
      <p style="font-size:11px;color:#64748b;margin-top:16px;">
        Delivered via Shalom Connect Gmail Bridge • Retention: 12 weekly backups • Schedule: Every Sunday 11:00 PM IST.
      </p>
    </div>"""


def run_backup(retries: int = 3) -> dict:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    now_ist = datetime.now(IST)
    stamp = now_ist.strftime("%Y-%m-%d_%H%M")
    backup_id = f"bkp_{now_ist.strftime('%Y%m%d_%H%M%S')}"
    filename = f"ShalomConnect_Backup_{stamp}.zip"
    zip_path = BACKUP_DIR / filename
    warnings = []
    download_url = os.environ.get("BACKUP_DOWNLOAD_URL", "").strip() or "https://store.shalomconnect.in/dashboard.html"

    try:
        last_err = None
        rtdb_data = None
        for attempt in range(1, retries + 1):
            try:
                rtdb_data = fetch_rtdb_node("/")
                break
            except Exception as exc:
                last_err = exc
                if attempt < retries:
                    time.sleep(2 * attempt)
        if rtdb_data is None:
            raise RuntimeError(f"Failed to fetch RTDB after {retries} attempts: {last_err}")

        rtdb_clean = redact_secrets({k: v for k, v in rtdb_data.items() if k not in ("system_backups", "system_config")})
        catalog = extract_catalog_snapshot()

        counts = {
            "products": len(catalog.get("products", [])),
            "categories": len(catalog.get("categories", [])),
            "stockRecords": len(rtdb_clean.get("stock", {}) or {}),
            "bills": len(rtdb_clean.get("bills", {}) or {}),
            "purchases": len(rtdb_clean.get("purchases", {}) or {}),
            "orders": len(rtdb_clean.get("orders", {}) or {}),
            "stockMovements": len(rtdb_clean.get("stock_movements", {}) or {}),
            "stockChecks": len(rtdb_clean.get("stock_check", {}) or {}),
            "customers": len(rtdb_clean.get("customers", {}) or {}),
            "suppliers": len(rtdb_clean.get("parties", {}) or {}),
            "staffAccounts": len(rtdb_clean.get("staff_accounts", {}) or {}),
        }

        manifest = {
            "app": "Shalom Connect",
            "projectId": PROJECT_ID,
            "filename": filename,
            "istTimestamp": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
            "utcTimestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "timezone": "Asia/Kolkata",
            "counts": counts,
            "secretsRedacted": True,
        }

        payload_bytes = json.dumps({"rtdb": rtdb_clean, "catalog": catalog}, ensure_ascii=False, indent=2).encode("utf-8")
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
            zf.writestr("database_backup.json", payload_bytes)

        # Verify ZIP integrity BEFORE sending any notification or deleting old backups
        verify_zip_backup(zip_path)
        sha256 = hashlib.sha256(zip_path.read_bytes()).hexdigest()
        size_bytes = zip_path.stat().st_size
        removed = enforce_retention(RETENTION_COUNT)

        metadata = {
            "id": backup_id,
            "filename": filename,
            "createdAt": manifest["utcTimestamp"],
            "istTimestamp": manifest["istTimestamp"],
            "status": "success",
            "verificationStatus": "verified",
            "sizeBytes": size_bytes,
            "sha256": sha256,
            "counts": counts,
            "removedOldBackups": removed,
            "downloadUrl": download_url,
            "warnings": warnings,
        }

        subject = f"Shalom Connect Backup Verified — {filename}"
        html_body = render_backup_email_html(metadata, is_failure=False)
        email_res = send_via_gmail_bridge_with_retry(
            ADMIN_EMAIL,
            subject,
            html_body,
            idempotency_key=f"shalom-store-backup-{backup_id}",
        )
        metadata["emailSent"] = bool(email_res.get("ok"))
        metadata["emailStatus"] = "deduplicated" if email_res.get("deduplicated") else ("sent" if email_res.get("ok") else "failed")
        metadata["emailSentAt"] = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z") if email_res.get("ok") else ""
        metadata["emailNote"] = "Delivered via Gmail Bridge" if email_res.get("ok") else str(email_res.get("error", "Email failed"))
        if not metadata["emailSent"]:
            warnings.append(metadata["emailNote"])

        write_rtdb_backup_metadata(backup_id, metadata)
        print(json.dumps(metadata, indent=2, ensure_ascii=False))
        return metadata

    except Exception as exc:
        err_msg = str(exc)
        metadata = {
            "id": backup_id,
            "filename": filename,
            "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "istTimestamp": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
            "status": "failed",
            "verificationStatus": "failed",
            "sizeBytes": 0,
            "counts": {},
            "downloadUrl": download_url,
            "warnings": [err_msg],
        }
        fail_res = send_via_gmail_bridge_with_retry(
            ADMIN_EMAIL,
            f"ALERT: Shalom Connect Weekly Backup FAILED — {stamp}",
            render_backup_email_html(metadata, is_failure=True, error_msg=err_msg),
            idempotency_key=f"shalom-store-backup-fail-{backup_id}",
        )
        metadata["emailSent"] = bool(fail_res.get("ok"))
        metadata["emailStatus"] = "sent" if fail_res.get("ok") else "failed"
        metadata["emailNote"] = "Failure alert sent via Gmail Bridge" if fail_res.get("ok") else str(fail_res.get("error", ""))
        try:
            write_rtdb_backup_metadata(backup_id, metadata)
        except Exception:
            pass
        print(json.dumps(metadata, indent=2, ensure_ascii=False))
        raise


def run_test_email() -> dict:
    now_ist = datetime.now(IST)
    stamp = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
    key = f"shalom-store-test-{now_ist.strftime('%Y%m%d%H%M%S')}"
    meta = {
        "filename": "ShalomConnect_Backup_TEST.zip",
        "istTimestamp": stamp,
        "sizeBytes": 410150,
        "verificationStatus": "test-mode",
        "counts": {"products": 1383, "stockRecords": 1383, "bills": 0, "purchases": 0, "customers": 110, "suppliers": 10},
        "downloadUrl": "https://store.shalomconnect.in/dashboard.html",
    }
    res = send_via_gmail_bridge_with_retry(
        ADMIN_EMAIL,
        f"Shalom Connect Backup Test Email — {stamp}",
        render_backup_email_html(meta, is_failure=False),
        idempotency_key=key,
    )
    print(json.dumps(res, indent=2, ensure_ascii=False))
    if not res.get("ok"):
        sys.exit(1)
    return res


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Shalom Connect Weekly Backup Manager")
    parser.add_argument("--verify-restore", metavar="ZIP_PATH", help="Verify a backup ZIP archive for restore readiness")
    parser.add_argument("--health", action="store_true", help="Check Gmail Bridge connectivity and remaining daily quota")
    parser.add_argument("--test-email", action="store_true", help="Send a test backup notification via Gmail Bridge")
    args = parser.parse_args()

    if args.verify_restore:
        m = verify_zip_backup(Path(args.verify_restore))
        print(json.dumps({"verified": True, "manifest": m}, indent=2, ensure_ascii=False))
        sys.exit(0)
    if args.health:
        q = check_gmail_bridge_quota()
        print(json.dumps(q, indent=2, ensure_ascii=False))
        sys.exit(0 if q.get("ok") else 1)
    if args.test_email:
        run_test_email()
        sys.exit(0)

    run_backup()
