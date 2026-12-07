# KadunaFix (Community Complaint Reporting System, Kaduna)

> **Notice:** KadunaFix is an independent student project built for Kaduna State residents and communities. It is **not** an official Kaduna State Government website. **For emergencies, call 112.**

A full-stack community issue reporting and status-tracking web application enabling Kaduna residents to log neighbourhood infrastructure problems (`Road`, `Water`, `Streetlight`, `Drainage and Flooding`, `Waste`, `Electricity`, `Other`), select their Kaduna **LGA** and **Ward** (23 LGAs, 255 wards), attach optional photo evidence, and track every status change (`Pending`, `In Progress`, `Resolved`, `Rejected`, `Withdrawn`).

---

## The Problem
Residents of Kaduna State struggle to report damaged roads, broken streetlights, water problems, blocked drainage, and other community issues to the authorities. Reports are made by phone, word of mouth, or visits to offices. There is no record, no proof, no tracking code, and no feedback, so residents never know whether anyone has seen their complaint. Authorities have no single organised list to prioritise from, and problems stay unfixed for months.

## The Solution
KadunaFix is a web platform where residents report a problem in a few minutes. A resident registers, chooses the category, the Local Government Area and ward, describes the problem, and attaches a photo. The system gives every complaint a unique tracking code (`CMP-YYYY-NNNNN`). Residents follow the status (`Pending`, `In Progress`, `Resolved`, `Rejected`) and can withdraw a complaint while it is `Pending`. Administrators see all complaints in one dashboard, search and filter them, update the status with a note, and every change is recorded in a history log.

## Competitive Advantage
* **Built for Kaduna State:** All 23 LGAs and their 255 wards are built in, so reports are tagged to the right area.
* **Photo evidence with privacy:** Uploaded photos are compressed on the server and location metadata (EXIF/GPS) is stripped for privacy.
* **Public tracking page:** Anyone can check a complaint's progress with its tracking code—no account needed.
* **Full status history:** Every complaint keeps a complete, timestamped status log for accountability.
* **Resident withdrawal:** Residents can withdraw their own `Pending` complaint while keeping it in the history.
* **Secure by design:** Hashed passwords, CSRF protection, rate limiting, role-based access control, and PostgreSQL-backed sessions.
* **Responsive civic interface:** Works cleanly on phones and laptops.
* **Open-source stack:** Runs on free, open tools (Node.js, Express, PostgreSQL) with no software licence cost.

---

## Features

* **Residents:**
  * Register and log in securely (rate-limited endpoints, `bcryptjs` password hashing, PostgreSQL-backed sessions).
  * View summary status counts (`Total`, `Pending`, `In Progress`, `Resolved`, `Rejected`, `Withdrawn`).
  * Submit complaints with unique sequence-generated tracking codes (`CMP-YYYY-NNNNN`), required Kaduna LGA & Ward selection, street/landmark, and optional JPG/PNG photo evidence (up to `10 MB`, compressed on the server with `sharp` to under `1 MB` with GPS/EXIF metadata stripped).
  * Search and filter only their own complaints by keyword/tracking code, category, and status.
  * Edit, **Withdraw** (marks `Withdrawn` and preserves history), or delete their own complaints **only while status is `Pending`**.
  * Track full chronological status history and reviewer remarks.
* **Administrators:**
  * Dedicated Admin Dashboard with system-wide status and 7-category breakdown counts.
  * Search and filter complaints across all residents (including `Withdrawn` complaints).
  * Update complaint status (`Pending`, `In Progress`, `Resolved`, `Rejected`) and add review remarks recorded in `complaint_status_history`.
  * Edit or delete complaints (with confirmation modal).
  * **Contact Messages** tab to view public contact form submissions and mark them as read.
* **Public Pages (Privacy-Safe):**
  * **Home** (`/`), **Track a Complaint** (`/track.html`), **Public Reports** (`/reports.html`), **Help** (`/help.html`), **Contact** (`/contact.html`), **About** (`/about.html`), **Categories** (`/categories.html`), **Resolved Issues** (`/resolved.html`), and **Credits** (`/credits.html`).
  * Public endpoints never expose names, emails, phones, descriptions, remarks, photos, or exact addresses.
* **Security:**
  * `bcryptjs` password hashing (12 rounds) and interactive masked CLI admin setup (`npm run db:admin`).
  * PostgreSQL session store (`connect-pg-simple`) with `HttpOnly`, `SameSite=Lax`, and `Secure` (production) cookies.
  * Synchronizer-token CSRF protection (`X-CSRF-Token`) on all state-changing requests.
  * Role-based access control (`requireAuth`, `requireRole('admin')`) and strict per-user SQL ownership checks.
  * Rate limiting on login, registration, tracking lookups, and contact form submissions.
  * Parameterised SQL queries (`$1, $2, ...`) everywhere, strict Helmet CSP headers with local fonts, magic-byte image validation, and `textContent`-escaped DOM rendering.

---

## Tech Stack

* **Frontend:** HTML5, CSS3, Bootstrap 5, Vanilla JavaScript, local `.woff2` fonts (`Bricolage Grotesque`, `Plus Jakarta Sans`, `JetBrains Mono`)
* **Backend:** Node.js, Express, `sharp`
* **Database:** PostgreSQL 19 locally (`localhost:5432`), compatible with Aiven PostgreSQL in production

---

## Local Setup (Windows / macOS / Linux)

### Prerequisites
* Node.js (v18+) and npm
* PostgreSQL running on `localhost:5432`
* Git

### Step-by-Step Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create your `.env` file (never commit it to Git):**
   ```bash
   # PowerShell:
   Copy-Item .env.example .env
   ```
   Open `.env` and fill in:
   * `SESSION_SECRET` — a long random secret string
   * `DB_PASSWORD` — your local PostgreSQL password (leave `DATABASE_URL` empty for local development)

3. **Initialize the database and schema:**
   ```bash
   npm run db:init
   ```
   This creates the `community_complaints` database if it does not exist (without dropping existing data) and applies `db/schema.sql`.

4. **Create an administrator account privately:**
   ```bash
   npm run db:admin
   ```
   Follow the terminal prompts; your admin password is masked (`*`) as you type.

5. **(Optional) Load sample complaint data:**
   ```bash
   npm run db:seed
   ```
   *Note: Sample data attaches to an existing user and never creates accounts with hardcoded passwords.*

6. **Run the server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser and verify [http://localhost:3000/api/health](http://localhost:3000/api/health).

---

## Deploying to Render with Aiven PostgreSQL

### Part 1: Set Up Aiven PostgreSQL
1. Log in to [Aiven Console](https://console.aiven.io/) and create a new **PostgreSQL** service.
2. Wait until the service status shows **Running**.
3. Copy the **Service URI** (starts with `postgres://avnadmin:...`).
4. Download the **CA Certificate** (`ca.pem`) from the Aiven service overview page.

### Part 2: Push Code to GitHub
1. Confirm `.env` and `certs/` are **not** tracked:
   ```bash
   git status
   ```
2. Push your `main` branch to GitHub.

### Part 3: Deploy Web Service on Render
1. Log in to [Render](https://dashboard.render.com/) → **New +** → **Web Service**.
2. Connect your GitHub repository.
3. Configure build & start commands:
   * **Runtime:** `Node`
   * **Build Command:** `npm install`
   * **Start Command:** `npm start`
   * **Health Check Path:** `/api/health`
4. Add **Environment Variables** in Render:
   * `NODE_ENV` = `production`
   * `SESSION_SECRET` = *(strong 64-character random hex string)*
   * `DATABASE_URL` = *(Aiven PostgreSQL Service URI)*
   * `DB_SSL` = `true`
   * `DB_CA_CERT` = *(full contents of Aiven's `ca.pem` certificate)*
5. Click **Create Web Service** and wait for the initial build.

### Part 4: Initialize Aiven Schema & Create Production Admin
Run these commands **once** from a temporary PowerShell window on your laptop (variables exist only in that window and are never saved to any file):

```powershell
$env:DATABASE_URL = "PASTE_YOUR_AIVEN_SERVICE_URI_HERE"
$env:DB_SSL = "true"
$env:DB_CA_CERT_PATH = "C:\path\to\ca.pem"

npm run db:init
npm run db:admin
```

Close that PowerShell window when finished. Then verify your live deployment at `https://<your-app>.onrender.com/api/health`.

---

## Project Info
* **Reference:** SIWES Project #51
* **Documentation:** [REST API Docs](docs/API.md) | [Project Report](docs/PROJECT_REPORT.md) | [Test Checklist](docs/TEST_CHECKLIST.md) | [Postman Collection](docs/postman_collection.json) | [Image Credits](docs/IMAGE_CREDITS.md)
