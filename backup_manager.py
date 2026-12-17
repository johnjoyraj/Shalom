#!/usr/bin/env python3
"""Shalom Connect — Automated Weekly Database Backup & Verification Manager.

Runs every Sunday at 11:00 PM IST (Asia/Kolkata) via GitHub Actions or CLI,
exports complete Firebase RTDB + catalog/config, redacts secrets, packages
ShalomConnect_Backup_YYYY-MM-DD_HHMM.zip, verifies integrity, enforces
12-week retention, logs metadata to /system_backups, and emails admin.
"""

import argparse
import hashlib
import hmac
import json
import os
import re
import smtplib
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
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
MAX_EMAIL_ATTACHMENT_BYTES = 20 * 1024 * 1024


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
    """Mint an OAuth2 access token from a Firebase service account JSON string."""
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


def fetch_rtdb_data() -> dict:
    sa_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
    token = os.environ.get("FIREBASE_AUTH_TOKEN", "").strip()

    if sa_json:
        token = get_google_access_token_from_sa(sa_json)

    if token:
        url = f"{DB_URL}/.json?access_token={token}"
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8")) or {}

    # Fallback to authenticated local Firebase CLI
    cmd = ["cmd", "/c", "firebase", "database:get", "/", "--project", PROJECT_ID] if os.name == "nt" else ["firebase", "database:get", "/", "--project", PROJECT_ID]
    proc = subprocess.run(cmd, cwd=str(BASE_DIR), capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(f"Firebase CLI fetch failed: {proc.stderr.strip() or proc.stdout.strip()}")
    return json.loads(proc.stdout) or {}


def write_rtdb_backup_metadata(backup_id: str, metadata: dict) -> None:
    sa_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
    token = os.environ.get("FIREBASE_AUTH_TOKEN", "").strip()
    if sa_json:
        token = get_google_access_token_from_sa(sa_json)

    if token:
        url = f"{DB_URL}/system_backups/{backup_id}.json?access_token={token}"
        data = json.dumps(metadata).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="PUT", headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30):
            return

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
        if "manifest.json" not in names or ("database_backup.json" not in names and "database_backup.enc" not in names):
            raise RuntimeError("ZIP archive missing required backup payload files")
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        if "database_backup.json" in names:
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


def send_backup_email(metadata: dict, zip_path: Path, warnings: list) -> tuple[bool, str]:
    smtp_host = os.environ.get("SMTP_HOST", "").strip()
    smtp_port = int(os.environ.get("SMTP_PORT", "587"))
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_pass = os.environ.get("SMTP_PASS", "").strip()
    if not (smtp_host and smtp_user and smtp_pass):
        return False, "SMTP credentials not configured (SMTP_HOST/SMTP_USER/SMTP_PASS); email skipped."

    msg = EmailMessage()
    msg["Subject"] = f"[Shalom Connect] Weekly Backup {metadata['status'].upper()} — {metadata['filename']}"
    msg["From"] = smtp_user
    msg["To"] = ADMIN_EMAIL

    size_kb = round(metadata["sizeBytes"] / 1024, 2)
    warn_text = "\n".join(f"- {w}" for w in warnings) if warnings else "None"
    body = (
        f"Shalom Connect Weekly Database Backup Report\n"
        f"==========================================\n"
        f"Backup Date & Time (IST): {metadata['istTimestamp']}\n"
        f"Completion Status: {metadata['status']}\n"
        f"Database Size: {size_kb} KB ({metadata['sizeBytes']} bytes)\n"
        f"Backup File Name: {metadata['filename']}\n"
        f"SHA-256: {metadata['sha256']}\n"
        f"Download Link: {metadata.get('downloadUrl') or 'Available in Admin Dashboard -> Backup & Export (or attached)'}\n"
        f"Warnings / Errors: {warn_text}\n"
    )
    msg.set_content(body)

    if zip_path.exists() and zip_path.stat().st_size <= MAX_EMAIL_ATTACHMENT_BYTES:
        msg.add_attachment(
            zip_path.read_bytes(),
            maintype="application",
            subtype="zip",
            filename=zip_path.name,
        )

    with smtplib.SMTP(smtp_host, smtp_port, timeout=30) as server:
        server.starttls()
        server.login(smtp_user, smtp_pass)
        server.send_message(msg)
    return True, f"Email delivered to {ADMIN_EMAIL}"


def run_backup(retries: int = 3) -> dict:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    now_ist = datetime.now(IST)
    stamp = now_ist.strftime("%Y-%m-%d_%H%M")
    filename = f"ShalomConnect_Backup_{stamp}.zip"
    zip_path = BACKUP_DIR / filename
    warnings = []

    last_err = None
    rtdb_data = None
    for attempt in range(1, retries + 1):
        try:
            rtdb_data = fetch_rtdb_data()
            break
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(2 * attempt)
    if rtdb_data is None:
        raise RuntimeError(f"Failed to fetch RTDB after {retries} attempts: {last_err}")

    # Exclude system_backups from nested self-backup
    rtdb_clean = redact_secrets({k: v for k, v in rtdb_data.items() if k != "system_backups"})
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

    verify_zip_backup(zip_path)
    sha256 = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    size_bytes = zip_path.stat().st_size

    # Enforce 12-week retention ONLY after new backup passes integrity verification
    removed = enforce_retention(RETENTION_COUNT)

    backup_id = f"bkp_{now_ist.strftime('%Y%m%d_%H%M%S')}"
    metadata = {
        "id": backup_id,
        "filename": filename,
        "createdAt": manifest["utcTimestamp"],
        "istTimestamp": manifest["istTimestamp"],
        "status": "success",
        "sizeBytes": size_bytes,
        "sha256": sha256,
        "counts": counts,
        "removedOldBackups": removed,
        "downloadUrl": os.environ.get("BACKUP_DOWNLOAD_URL", ""),
        "warnings": warnings,
    }

    email_sent, email_note = send_backup_email(metadata, zip_path, warnings)
    metadata["emailSent"] = email_sent
    metadata["emailNote"] = email_note
    if not email_sent:
        warnings.append(email_note)

    write_rtdb_backup_metadata(backup_id, metadata)
    print(json.dumps(metadata, indent=2, ensure_ascii=False))
    return metadata


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Shalom Connect Weekly Backup Manager")
    parser.add_argument("--verify-restore", metavar="ZIP_PATH", help="Verify a backup ZIP archive for restore readiness")
    args = parser.parse_args()

    if args.verify_restore:
        m = verify_zip_backup(Path(args.verify_restore))
        print(json.dumps({"verified": True, "manifest": m}, indent=2, ensure_ascii=False))
        sys.exit(0)

    run_backup()
