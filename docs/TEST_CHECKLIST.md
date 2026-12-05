# Manual & Security Test Checklist

Use this checklist before your SIWES presentation and after deploying to Render + Aiven.

---

## 1. Environment & Database
- [ ] `.env` exists locally with real credentials and is **not** tracked by Git (`git status` does not show `.env`).
- [ ] `npm run db:init` creates/verifies `users`, `complaints`, `complaint_status_history`, `user_sessions`, and `complaint_tracking_seq` without errors.
- [ ] `npm run db:admin` creates an administrator account with masked terminal password input.
- [ ] `GET /api/health` returns `{ "status": "ok", "database": "connected" }`.
- [ ] Stopping and restarting `npm run dev` preserves logged-in sessions (stored in PostgreSQL `user_sessions`).

## 2. Authentication & Rate Limiting
- [ ] Registering a new resident hashes the password (`bcryptjs`) and logs the resident in (`dashboard.html`).
- [ ] Attempting to pass `"role": "admin"` in `POST /api/auth/register` still creates a `resident` account.
- [ ] Submitting wrong credentials on `login.html` shows a generic `"Invalid email or password."` error.
- [ ] Sending more than 10 login attempts within 15 minutes returns `429 Too Many Requests`.
- [ ] Logging out destroys the session in `user_sessions` and redirects to `/login.html`.

## 3. Resident Workflow & Data Isolation
- [ ] Resident dashboard displays accurate status count cards (`Total`, `Pending`, `In Progress`, `Resolved`, `Rejected`).
- [ ] Submitting a complaint generates a unique tracking code (`CMP-YYYY-NNNNN`) and starts in `Pending`.
- [ ] Two concurrent complaint submissions never receive duplicate tracking codes.
- [ ] Search bar matches tracking code, title, or location; Category and Status filters update the table accurately.
- [ ] Edit and Delete buttons appear **only** while a complaint is `Pending` (and backend returns `403` if attempted after status changes).
- [ ] Clicking Delete opens a confirmation modal before deleting.
- [ ] **Cross-resident isolation:** Resident B cannot view, fetch photo, edit, or delete Resident A's complaint (`404 Not Found`).
- [ ] **Admin-route isolation:** A logged-in resident visiting `/admin.html` is redirected, and calling `/api/admin/*` returns `403 Forbidden`.

## 4. Optional Photo Upload Validation
- [ ] Selecting a valid `.jpg` or `.png` under 1 MB displays an instant client-side preview before upload.
- [ ] Uploading a file larger than 1 MB is rejected with a clear error message.
- [ ] Uploading a non-image file (or `.html`/`.txt` renamed to `.jpg`) is rejected by magic-byte inspection (`400 Bad Request`).
- [ ] Uploaded photo loads properly inside the Track/View detail modal via `/api/complaints/:id/photo`.

## 5. Admin Workflow & Status History
- [ ] Admin dashboard displays system-wide status counts and category counts (`Road`, `Water`, `Streetlight`, `Other`).
- [ ] Admin search finds complaints by tracking code, keyword, resident name, or resident email.
- [ ] Updating status (`Pending` → `In Progress` → `Resolved` / `Rejected`) with remarks updates both the complaint and `complaint_status_history`.
- [ ] Resident Track/View modal displays the full chronological timeline with timestamps, remarks, and admin actor name.
- [ ] Admin can edit complaint details and delete complaints (with confirmation modal).

## 6. Security Checks
- [ ] Submitting `POST`, `PUT`, `PATCH`, or `DELETE` without `X-CSRF-Token` fails with `403 Forbidden`.
- [ ] Entering `<script>alert('xss')</script>` in a complaint title or remark renders as harmless plain text (escaped output).
- [ ] Response headers include Helmet protections (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`).
