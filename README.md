# Advantis Warehouse Damage Tracker (Advantis 3PL — Siyambalape)

A mobile-first, frosted-glass enterprise web application for warehouse floor supervisors at **Advantis 3PL Siyambalape** to log damaged inventory in real time, retain a searchable 60-day damage history, and export claim-ready `.xlsx` reports for factory claims and internal audits.

Designed specifically for **zero-credential enterprise handover**: no personal Google Sheet URLs, credentials, or API tokens are hardcoded anywhere in this repository.

---

## Key Features

- **Floor Supervisor Damage Entry Form**
  - **Date:** Defaults to `Asia/Colombo` today, editable via date picker.
  - **Item / SKU Code:** Uppercase autocomplete input pre-seeded with `AM 549 89` (`Dettol 4L`) and sample warehouse SKUs, plus custom SKU entry and `.xlsx` SKU Master import.
  - **Item Description:** Auto-fills for known SKUs or accepts custom edits.
  - **Damaged Quantity:** Large mobile-first `-` / `+` stepper + numeric input (minimum `1`).
  - **Issue Type (Required):** High-contrast toggle cards for `Production Issue` (Factory Claim) vs `Handling / Warehouse Issue`.
  - **Verified By:** Quick-select supervisor chips, dropdown list, and custom name entry.
  - **Remarks:** Optional batch/pallet/incident note.
- **60-Day Retention Log & Factory Claim Export**
  - KPI summary cards: Total Damaged Units, Production Issues, Handling Issues, and Today's Logged Entries.
  - Filterable by `Last 7 Days`, `Last 30 Days`, `Last 60 Days (Active)`, and `All`, plus instant search by Item Code, Description, or Supervisor.
  - Native `.xlsx` export via SheetJS (`xlsx`) filtered by Date Range and Issue Type (`All Issues`, `Production Issue Only - Factory Claim`, `Handling Issue Only`) with columns:
    `Date`, `Item Code`, `Item Description`, `Damaged Quantity`, `Issue Type`, `Verified By`, `Remarks`.
  - Print / PDF Summary view via browser print (`window.print()`).
  - `Import SKU Master (.xlsx)` button to load company SKU catalogs into `localStorage`.
- **Real-Time Multi-Device Sync & Offline Auto-Flush**
  - Automatic 10-second background polling whenever the browser tab is active (`document.visibilityState === 'visible'`), silently merging entries from other floor supervisors without resetting active form inputs.
  - Instant offline queue auto-flush when connectivity returns (`online` event) and on every poll cycle.
  - Live `Last synced: HH:MM:SS` indicator with animated connection pulse dot in the top-right status pill.
  - Apps Script backend protected with `LockService.getScriptLock()`, duplicate `ID` prevention on retries, and 9th column `Logged_At` (`Asia/Colombo` audit timestamp).

---

## Advantis 3PL Handover & Deployment Guide

Advantis IT can connect their own Google Workspace sheet in under 5 minutes either **in-app** (recommended for static hosting) or via **environment variables**.

### Option A: Self-Service In-App Handover Setup (No Redeploy Needed)

1. Open the deployed web app and click **Handover Setup** in the top-right header.
2. Enter the Admin PIN (default: `1234`, stored in `localStorage` and changeable once unlocked).
3. Create a new Google Sheet in the Advantis Google account:
   - Rename the first sheet tab to `Damage_Logs`.
   - Set Row 1 headers (`A1:I1`) to:
     ```text
     ID | Date | Item_Code | Item_Description | Quantity | Issue_Type | Verified_By | Remarks | Logged_At
     ```
4. In the Google Sheet, go to **Extensions → Apps Script**.
5. Click **Copy Apps Script (`Code.gs`)** inside the Handover Setup modal and paste it into `Code.gs` (optionally update `API_TOKEN`).
6. Click **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
7. Authorize the script, copy the `/exec` Web App URL, paste it into the modal along with the Security Token, and click **Test & Connect**.

### Option B: Build-Time Environment Variables (Pre-Configured Company Deployment)

Copy `.env.example` to `.env.local` (never commit `.env.local`) and configure:

```env
VITE_SHEETS_API_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
VITE_SHEETS_API_TOKEN=YOUR_COMPANY_SECURITY_TOKEN
```

> Settings saved inside the in-app **Handover Setup** modal override environment variables per browser; clicking **Disconnect Saved Sheet** reverts to environment variables or `Local Offline Mode`.

---

## Local Development & Production Build

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Type-check and build production bundle
npm run build
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **Icons:** `lucide-react`
- **Excel Import / Export:** `xlsx` (SheetJS)
- **Backend Integration:** Decoupled Google Apps Script (`Code.gs`) + Google Sheets (`Damage_Logs`)
