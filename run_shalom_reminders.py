#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Shalom Kerala Stores — Background Desktop Reminder Watcher
Runs on the shop PC and triggers Windows desktop alerts / console reminders
according to the Blueprint schedule (Mon-Sat 10:00 AM - 8:30 PM, Sun Closed).
"""

import json
import os
import subprocess
import time
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATE_FILE = os.path.join(BASE_DIR, "ops_automation_state.json")

DEFAULT_REMINDERS = [
    {"id": "rem-opening", "time": "09:30", "frequency": "mon-sat", "title": "Opening Checklist & Float Check", "description": "Open shop by 10:00 AM, check scanner/printer/float & essential stock.", "owner": "Opening Staff", "enabled": True},
    {"id": "rem-fresh-stock", "time": "10:00", "frequency": "mon-sat", "title": "Fresh/Perishable & Priority Stock Count", "description": "Count Nendran banana, kappa, coconut, small shallots & fish.", "owner": "Stock Check Staff", "enabled": True},
    {"id": "rem-midday-orders", "time": "14:00", "frequency": "mon-sat", "title": "Mid-Day Pending Orders & Expiry Spot Check", "description": "Review pending WhatsApp/online orders & FEFO shelf order.", "owner": "Billing Staff", "enabled": True},
    {"id": "rem-pre-close", "time": "20:15", "frequency": "mon-sat", "title": "Pre-Closing Stock & Expiry Wrap-up", "description": "Log damaged/expired/wasted items and daily cycle-count items.", "owner": "Closing Staff", "enabled": True},
    {"id": "rem-closing-cash", "time": "20:30", "frequency": "mon-sat", "title": "Closing Checklist & Cash Handover", "description": "Count physical cash, verify UPI settlements & submit handover to Owner.", "owner": "Closing Staff + Owner", "enabled": True},
    {"id": "rem-escalation", "time": "21:00", "frequency": "mon-sat", "title": "Daily Uncompleted Task Escalation", "description": "Review incomplete checklist items & cash variances.", "owner": "Owner (John Joy)", "enabled": True},
    {"id": "rem-weekly-cycle", "time": "10:30", "frequency": "weekly-mon", "title": "Weekly Cycle Count & Purchase Planning", "description": "Review Essential Products reorder list & supplier orders.", "owner": "Owner + Staff", "enabled": True},
    {"id": "rem-weekly-expiry", "time": "18:00", "frequency": "weekly-sat", "title": "Weekly Expiry Review & Customer-Service Coaching", "description": "Audit 30/14/7/2-day near-expiry batches & 15-min staff coaching.", "owner": "Owner + Staff", "enabled": True},
    {"id": "rem-monthly-review", "time": "10:00", "frequency": "monthly-1", "title": "Monthly Business Performance & KPI Review", "description": "Review sales, gross margin, expenses, wastage & supplier dues.", "owner": "Owner (John Joy)", "enabled": True},
]


def load_reminders():
    if os.path.exists(STATE_FILE):
        try:
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data.get("reminders"), list) and data["reminders"]:
                    return data["reminders"]
        except Exception:
            pass
    return DEFAULT_REMINDERS


def is_due_today(rem, now_dt):
    if not rem.get("enabled", True):
        return False
    freq = rem.get("frequency", "mon-sat")
    dow = now_dt.weekday()  # 0=Mon..6=Sun
    if freq == "daily":
        return True
    if freq == "mon-sat":
        return dow <= 5
    if freq == "weekly-mon":
        return dow == 0
    if freq == "weekly-sat":
        return dow == 5
    if freq == "monthly-1":
        return now_dt.day == 1
    return True


def show_windows_toast(title, body):
    ps_script = f"""
    Add-Type -AssemblyName System.Windows.Forms
    $notify = New-Object System.Windows.Forms.NotifyIcon
    $notify.Icon = [System.Drawing.SystemIcons]::Information
    $notify.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]::Info
    $notify.BalloonTipTitle = 'Shalom Stores: {title.replace("'", "''")}'
    $notify.BalloonTipText = '{body.replace("'", "''")}'
    $notify.Visible = $true
    $notify.ShowBalloonTip(8000)
    Start-Sleep -Seconds 2
    $notify.Dispose()
    """
    try:
        subprocess.Popen(
            ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except Exception:
        pass


def main():
    print("=" * 64)
    print("🌴 SHALOM KERALA STORES — BACKGROUND REMINDER WATCHER")
    print("   Hours: Mon-Sat 10:00 AM - 8:30 PM | Sunday Closed")
    print("=" * 64)
    fired_today = {}

    while True:
        now_dt = datetime.now()
        today_key = now_dt.strftime("%Y-%m-%d")
        cur_hhmm = now_dt.strftime("%H:%M")

        if today_key not in fired_today:
            fired_today = {today_key: set()}

        for rem in load_reminders():
            rid = rem.get("id")
            rtime = rem.get("time", "")
            if rid in fired_today[today_key]:
                continue
            if not is_due_today(rem, now_dt):
                continue
            if rtime == cur_hhmm:
                fired_today[today_key].add(rid)
                title = rem.get("title", "Store Reminder")
                desc = f"{rem.get('description', '')} (Owner: {rem.get('owner', 'Staff')})"
                print(f"[{cur_hhmm}] ⏰ {title} -> {desc}")
                show_windows_toast(title, desc)

        time.sleep(20)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n🛑 Reminder watcher stopped.")
