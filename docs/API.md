# REST API Documentation — Community Complaint Reporting System

Base URL (Local): `http://localhost:3000`  
Base URL (Production): `https://<your-render-service>.onrender.com`

---

## Authentication, Sessions & CSRF

* **Session Cookie:** `ccrs.sid` (`HttpOnly`, `SameSite=Lax`, `Secure` in production), persisted in PostgreSQL (`user_sessions`).
* **CSRF Protection:** Every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) requires the `X-CSRF-Token` header matching the session's CSRF token returned by `GET /api/auth/csrf`, `GET /api/auth/me`, `POST /api/auth/register`, or `POST /api/auth/login`.
* **Rate Limits:**
  * `POST /api/auth/login`: max **10** requests per IP per **15 minutes** (`429 Too Many Requests`).
  * `POST /api/auth/register`: max **10** requests per IP per **1 hour** (`429 Too Many Requests`).

---

## 1. System Health

### `GET /api/health`
Checks Express server and PostgreSQL database connectivity.
* **Auth:** Public
* **Response `200 OK`:**
  ```json
  {
    "status": "ok",
    "database": "connected",
    "dbName": "community_complaints"
  }
  ```

---

## 2. Authentication Endpoints (`/api/auth`)

### `GET /api/auth/csrf`
Initializes a session if needed and returns the current `csrfToken`.
* **Auth:** Public
* **Response `200 OK`:**
  ```json
  {
    "csrfToken": "64_char_hex_token"
  }
  ```

### `GET /api/auth/me`
Returns current authentication state, public user object, and `csrfToken`.
* **Auth:** Public
* **Response `200 OK` (logged in):**
  ```json
  {
    "authenticated": true,
    "user": {
      "id": 2,
      "full_name": "Amina Bello",
      "email": "amina@example.com",
      "phone": "08012345678",
      "address": "Ward 3, Sabo",
      "role": "resident",
      "created_at": "2026-12-04T23:00:00.000Z"
    },
    "csrfToken": "..."
  }
  ```

### `POST /api/auth/register`
Registers a new **resident** account (server forces `role = 'resident'`).
* **Headers:** `X-CSRF-Token: <token>`, `Content-Type: application/json`
* **Body:**
  ```json
  {
    "full_name": "Amina Bello",
    "email": "amina@example.com",
    "phone": "08012345678",
    "address": "No. 4 Market Road",
    "password": "StrongPassword123!"
  }
  ```
* **Validation:** `full_name` (2–120 chars), valid `email`, `password` (8–128 chars), optional `phone` (<= 30), optional `address` (<= 255).
* **Responses:** `201 Created`, `400 Bad Request`, `403 Forbidden` (bad CSRF), `409 Conflict` (duplicate email), `429 Too Many Requests`.

### `POST /api/auth/login`
Logs in a resident or admin, regenerates the session ID, and rotates the CSRF token.
* **Headers:** `X-CSRF-Token: <token>`, `Content-Type: application/json`
* **Body:**
  ```json
  {
    "email": "amina@example.com",
    "password": "StrongPassword123!"
  }
  ```
* **Responses:** `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden` (bad CSRF), `429 Too Many Requests`.

### `POST /api/auth/logout`
Destroys the session in PostgreSQL and clears `ccrs.sid`.
* **Headers:** `X-CSRF-Token: <token>`
* **Response `200 OK`:** `{ "message": "Logged out successfully." }`

---

## 3. Resident Complaint Endpoints (`/api/complaints`)

All routes require an active session (`401 Unauthorized` otherwise) and are strictly scoped to `req.session.user.id`.

### `GET /api/complaints`
Lists only the logged-in resident's complaints plus status counts.
* **Query Parameters (optional):**
  * `search`: case-insensitive match against `tracking_code`, `title`, `location`, `description`
  * `category`: `Road` | `Water` | `Streetlight` | `Other`
  * `status`: `Pending` | `In Progress` | `Resolved` | `Rejected`
* **Response `200 OK`:**
  ```json
  {
    "counts": {
      "total": 3,
      "pending": 1,
      "in_progress": 1,
      "resolved": 1,
      "rejected": 0
    },
    "complaints": [
      {
        "id": 5,
        "tracking_code": "CMP-2026-00005",
        "user_id": 2,
        "title": "Blocked culvert at Unity Road",
        "category": "Road",
        "location": "Unity Road Junction",
        "description": "Stormwater is overflowing onto the road.",
        "status": "Pending",
        "admin_remarks": null,
        "has_photo": true,
        "photo_mime": "image/jpeg",
        "photo_size": 245120,
        "created_at": "2026-12-04T23:10:00.000Z",
        "updated_at": "2026-12-04T23:10:00.000Z"
      }
    ]
  }
  ```

### `GET /api/complaints/:id`
Returns one complaint owned by the resident along with its chronological `history`.
* **Responses:** `200 OK`, `400 Bad Request` (invalid ID), `404 Not Found` (not found or owned by another user).

### `GET /api/complaints/:id/photo`
Streams the stored JPG/PNG photo (`BYTEA`) with `Content-Type` and `X-Content-Type-Options: nosniff`.
* **Auth:** Complaint owner OR `admin`.
* **Responses:** `200 OK` (binary image), `404 Not Found`.

### `POST /api/complaints`
Creates a new complaint in `Pending` status and records the initial `complaint_status_history` entry in a SQL transaction.
* **Headers:** `X-CSRF-Token: <token>`
* **Body:** `multipart/form-data` (recommended when uploading a photo) or `application/json`:
  * `title` (5–150 chars, required)
  * `category` (`Road` | `Water` | `Streetlight` | `Other`, required)
  * `location` (3–200 chars, required)
  * `description` (10–2000 chars, required)
  * `photo` (optional file, `.jpg`/`.jpeg`/`.png`, max `1 MB`, validated by magic bytes)
* **Response `201 Created`:** `{ "message": "Complaint submitted successfully.", "complaint": { ... } }`

### `PUT /api/complaints/:id`
Edits the resident's own complaint **only while `status === 'Pending'`**.
* **Headers:** `X-CSRF-Token: <token>`
* **Body:** `multipart/form-data` or `application/json` (`title`, `category`, `location`, `description`, optional `photo`, optional `remove_photo: "true"`).
* **Responses:** `200 OK`, `400 Bad Request`, `403 Forbidden` (if no longer `Pending`), `404 Not Found`.

### `DELETE /api/complaints/:id`
Deletes the resident's own complaint **only while `status === 'Pending'`**.
* **Headers:** `X-CSRF-Token: <token>`
* **Responses:** `200 OK`, `403 Forbidden` (if no longer `Pending`), `404 Not Found`.

---

## 4. Admin Endpoints (`/api/admin`)

All routes require `role === 'admin'` (`401` if unauthenticated, `403` if resident).

### `GET /api/admin/stats`
Returns system-wide counts by status and category.
* **Response `200 OK`:**
  ```json
  {
    "counts": {
      "total": 12,
      "pending": 4,
      "in_progress": 3,
      "resolved": 4,
      "rejected": 1
    },
    "byCategory": {
      "Road": 5,
      "Water": 3,
      "Streetlight": 2,
      "Other": 2
    }
  }
  ```

### `GET /api/admin/complaints`
Lists all complaints across all residents, including `resident_name`, `resident_email`, `resident_phone`.
* **Query Parameters:** `search`, `category`, `status`.

### `GET /api/admin/complaints/:id`
Returns full complaint details + resident info + chronological `history`.

### `PUT /api/admin/complaints/:id`
Edits complaint details (`title`, `category`, `location`, `description`, optional `photo`, optional `remove_photo`).
* **Headers:** `X-CSRF-Token: <token>`

### `PATCH /api/admin/complaints/:id/status`
Updates `status` and `admin_remarks`, and atomically appends a row to `complaint_status_history`.
* **Headers:** `X-CSRF-Token: <token>`, `Content-Type: application/json`
* **Body:**
  ```json
  {
    "status": "In Progress",
    "remark": "Engineering team dispatched to inspect the site."
  }
  ```
* **Allowed statuses:** `Pending`, `In Progress`, `Resolved`, `Rejected`.

### `DELETE /api/admin/complaints/:id`
Deletes any complaint and its cascading status history.
* **Headers:** `X-CSRF-Token: <token>`
