# Community Complaint Reporting System, Kaduna (SIWES Project #51)

> **Student Project Disclaimer:** This is an independent SIWES student project (#51) built for Kaduna State residents and communities. It is **not** an official Kaduna State Government website; complaints are reviewed inside this student demonstration portal.

A full-stack community issue reporting portal enabling Kaduna residents to log neighbourhood infrastructure problems (`Road`, `Water`, `Streetlight`, `Other`), attach optional photo evidence, and track every status change (`Pending`, `In Progress`, `Resolved`, `Rejected`) through a transparent audit timeline.

---

## Features

* **Residents:**
  * Register and log in securely (rate-limited endpoints, `bcryptjs` password hashing, PostgreSQL-backed sessions).
  * View summary status counts (`Total`, `Pending`, `In Progress`, `Resolved`, `Rejected`).
  * Submit complaints with unique sequence-generated tracking codes (`CMP-YYYY-NNNNN`) and optional JPG/PNG photo evidence (max 1 MB, stored in PostgreSQL `BYTEA`).
  * Search and filter only their own complaints by keyword/tracking code, category, and status.
  * Edit or delete their own complaints **only while status is `Pending`** (with confirmation modal).
  * Track full chronological status history and reviewer remarks.
* **Administrators:**
  * Dedicated Admin Dashboard with system-wide status and category breakdown counts.
  * Search and filter complaints across all residents.
  * Update complaint status (`Pending`, `In Progress`, `Resolved`, `Rejected`) and add review remarks recorded in `complaint_status_history`.
  * Edit or delete complaints (with confirmation modal).
* **Security:**
  * `bcryptjs` password hashing (12 rounds) and interactive masked CLI admin setup (`npm run db:admin`).
  * PostgreSQL session store (`connect-pg-simple`) with `HttpOnly`, `SameSite=Lax`, and `Secure` (production) cookies.
  * Synchronizer-token CSRF protection (`X-CSRF-Token`) on all state-changing requests.
  * Role-based access control (`requireAuth`, `requireRole('admin')`) and strict per-user SQL ownership checks.
  * Rate limiting on `/api/auth/login` and `/api/auth/register`.
  * Parameterised SQL queries (`$1, $2, ...`) everywhere, Helmet CSP headers, magic-byte image validation, and `textContent`-escaped DOM rendering.

---

## Tech Stack

* **Frontend:** HTML5, CSS3, Bootstrap 5, Bootstrap Icons, Vanilla JavaScript
* **Backend:** Node.js, Express
* **Database:** PostgreSQL 19 locally (`localhost:5432`), compatible with Aiven PostgreSQL in production

---

## Project Structure

```text
community-complaints/
├── config/db.js                 # PostgreSQL pool (local & Aiven SSL)
├── controllers/                 # Auth, resident complaint, and admin handlers
├── db/
│   ├── schema.sql               # Tables, tracking sequence, indexes
│   ├── seed.sql                 # Safe sample complaints (no default-password accounts)
│   ├── initDb.js                # Non-destructive DB & schema initializer
│   ├── seedDb.js                # Node runner for seed.sql
│   └── createAdmin.js           # Interactive hidden-password admin CLI
├── docs/
│   ├── API.md                   # REST API reference
│   ├── PROJECT_REPORT.md        # Problem, users, solution, wireframes & DB design
│   ├── TEST_CHECKLIST.md        # Manual & security QA checklist
│   └── postman_collection.json  # Postman v2.1 collection
├── middleware/                  # Auth, CSRF, rate limiting, Multer upload, errors
├── public/                      # Static HTML, CSS, and vanilla JS frontend
├── routes/                      # Express routers (/api/auth, /api/complaints, /api/admin)
├── utils/validators.js          # Input validation & allowlists
├── .env.example                 # Environment variable template
├── package.json
└── server.js                    # Express entry point
```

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
1. Log in to [Aiven Console](https://console.aiven.io/) and create a new **PostgreSQL** service (choose the free tier / preferred region).
2. Wait until the service status shows **Running**.
3. Copy the **Service URI** (starts with `postgres://avnadmin:...`).
4. Download the **CA Certificate** (`ca.pem`) from the Aiven service overview page.

### Part 2: Push Code to GitHub
1. Confirm `.env` and `certs/` are **not** tracked:
   ```bash
   git status
   ```
2. Push your `main` branch to your GitHub repository:
   ```bash
   git remote add origin https://github.com/<your-username>/community-complaints.git
   git push -u origin main
   ```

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
   * `SESSION_SECRET` = *(generate a strong 64-character random hex string)*
   * `DATABASE_URL` = *(paste your Aiven PostgreSQL Service URI)*
   * `DB_SSL` = `true`
   * `DB_CA_CERT` = *(paste the full contents of Aiven's `ca.pem` certificate)*
5. Click **Create Web Service** and wait for the initial build.

### Part 4: Initialize Aiven Schema & Create Production Admin
Once the Render service is live (or from your local terminal temporarily pointing `.env` or one-off shell to Aiven):
* **Option A (Render Shell):** Open the **Shell** tab on your Render service and run:
  ```bash
  npm run db:init
  npm run db:admin
  ```
* **Option B (From Local Machine before going live):** Run `npm run db:init` and `npm run db:admin` against the Aiven `DATABASE_URL` + `DB_CA_CERT_PATH`, then clear those cloud values from your local `.env`.

Verify your live deployment by visiting `https://<your-app>.onrender.com/api/health`.

---

## Documentation & Testing Resources

* [REST API Documentation](docs/API.md)
* [SIWES Project Report & Wireframes](docs/PROJECT_REPORT.md)
* [Manual & Security Test Checklist](docs/TEST_CHECKLIST.md)
* [Postman Collection (v2.1)](docs/postman_collection.json)
