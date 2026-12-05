# SIWES Project #51 Report — Community Complaint Reporting System, Kaduna

> **Disclaimer:** This is a student SIWES project demonstrating a community complaint tracking workflow for Kaduna State, Nigeria. It is **not** an official Kaduna State Government website, and submissions are reviewed inside this student demonstration portal.

## 1. Problem Statement
In many communities across Kaduna State, residents lack a structured, transparent way to log and follow up on everyday neighbourhood infrastructure issues such as damaged roads, burst water pipes, or faulty streetlights. Informal reports made verbally or on paper are easily lost, cannot be tracked by residents, lack visual evidence, and leave reviewers without a centralized dashboard to prioritize and audit resolution progress.

---

## 2. Target Users
1. **Kaduna Community Residents:** Residents across Kaduna State (covering areas, streets, landmarks, and LGAs) who need a fast, mobile-friendly way to submit issues with optional photos, edit or withdraw mistakes while `Pending`, and track progress.
2. **Project Administrators / Reviewers:** Designated system reviewers responsible for inspecting incoming complaints, filtering issues by category or status, updating complaint statuses, and recording review remarks for transparency.

---

## 3. Proposed Solution & Architecture
The **Community Complaint Reporting System, Kaduna** is a full-stack web application built with:
* **Frontend:** Responsive HTML5, CSS3, Bootstrap 5, and vanilla JavaScript.
* **Backend:** Node.js + Express REST API using controller/route/middleware separation.
* **Database:** PostgreSQL (running on PostgreSQL 19 locally and compatible with Aiven PostgreSQL in the cloud).

### Key Capabilities
* **Unique Tracking Codes:** Every complaint receives a collision-free tracking code (`CMP-YYYY-NNNNN`) powered by a PostgreSQL `SEQUENCE`.
* **Pending-Only Resident Edits/Deletes:** Residents can modify or delete their own complaints only while `status = 'Pending'`; once reviewers begin handling an issue, the record becomes locked for residents.
* **Full Status Audit Trail:** Every status change (`Pending`, `In Progress`, `Resolved`, `Rejected`) is logged in `complaint_status_history` inside an atomic SQL transaction.
* **Database-Stored Photo Evidence:** Optional JPG/PNG photos (max 1 MB, validated by magic bytes) are stored in PostgreSQL `BYTEA` so attachments survive server restarts on Render.
* **Defense-in-Depth Security:** `bcryptjs` password hashing, PostgreSQL-backed sessions (`connect-pg-simple`), role-based access control, Synchronizer-Token CSRF protection, rate limiting on login/registration, parameterised SQL queries, Helmet CSP headers, and `textContent`-escaped DOM output.

---

## 4. Page Sketches (UI Wireframes)

### A. Home Page (`index.html`)
```text
+-----------------------------------------------------------------------+
| [Community Complaint Reporting System, Kaduna]  Home [Log In][Register]|
+-----------------------------------------------------------------------+
|  HERO BANNER                                   | Supported Categories |
|  Kaduna, see a problem? Report it and track it.| - Road & Drainage    |
|  [Report a Complaint]   [Sign In]              | - Water Supply       |
|                                                | - Streetlights       |
|                                                | - Other              |
+-----------------------------------------------------------------------+
| [Notice: Student SIWES Project — Not an official Kaduna Govt website] |
| [1. Register & Submit]   [2. Unique Code]   [3. Transparent Timeline] |
+-----------------------------------------------------------------------+
```

### B. Register & Login Pages (`register.html`, `login.html`)
```text
+---------------------------------------------------+
| [CommunityFix]   Home          [Log In][Register] |
+---------------------------------------------------+
|         +-------------------------------+         |
|         | Title (Register / Sign In)    |         |
|         | [Alert Banner Area]           |         |
|         | Full Name / Email / Phone     |         |
|         | Password / Confirm Password   |         |
|         | [ Submit Button ]             |         |
|         +-------------------------------+         |
+---------------------------------------------------+
```

### C. Resident Dashboard (`dashboard.html`)
```text
+-----------------------------------------------------------------------+
| [CommunityFix]   Home         My Complaints   Name (resident) [Logout]|
+-----------------------------------------------------------------------+
| My Complaints                              [ + Report New Complaint ] |
| [Total: 4] [Pending: 1] [In Progress: 1] [Resolved: 1] [Rejected: 1]  |
|-----------------------------------------------------------------------|
| Search: [________________] Category: [All v] Status: [All v] [Search] |
|-----------------------------------------------------------------------|
| Code           | Title & Location | Category | Status      | Actions  |
| CMP-2026-00001 | Pothole / Ward 3 | Road     | Pending     | View/Ed/Del|
| CMP-2026-00002 | Pipe / Indep Ave | Water    | In Progress | View [Lock]|
+-----------------------------------------------------------------------+
```

### D. Track / Status Timeline Modal (Resident & Admin)
```text
+---------------------------------------------------------------+
| [CMP-2026-00002] Burst water pipe along Independence Ave  [X] |
+---------------------------------------------------------------+
| [Water] [In Progress]    Location: No. 14 Independence Ave    |
| Description: Clean water leaking from underground main...     |
| Latest Official Remark: Maintenance crew dispatched.          |
| Attached Photo: [ Image Preview ]                             |
|                                                               |
| Status History Timeline:                                      |
|  o [Pending]      Initial submission       - Resident (Time)  |
|  |                                                            |
|  o [In Progress]  from Pending             - Admin (Time)     |
|                   "Maintenance crew dispatched."              |
+---------------------------------------------------------------+
```

### E. Admin Dashboard (`admin.html`)
```text
+-----------------------------------------------------------------------+
| [CommunityFix]   Home       Admin Dashboard   Name (admin)   [Logout] |
+-----------------------------------------------------------------------+
| [Total: 12] [Pending: 4] [In Progress: 3] [Resolved: 4] [Rejected: 1] |
| Category pills: [Road: 5] [Water: 3] [Streetlight: 2] [Other: 2]      |
|-----------------------------------------------------------------------|
| Search: [code/title/resident] Category: [All v] Status: [All v] [Go]  |
|-----------------------------------------------------------------------|
| Code           | Complaint    | Resident  | Cat  | Status  | Actions  |
| CMP-2026-00001 | Pothole      | Amina B.  | Road | Pending | Manage/E/D|
+-----------------------------------------------------------------------+
```

---

## 5. Database Design

### Entity Relationship Diagram
```text
+---------------+       1:N       +-------------------+       1:N       +---------------------------+
|     users     |----------------<|    complaints     |----------------<| complaint_status_history  |
+---------------+                 +-------------------+                 +---------------------------+
| PK id         |                 | PK id             |                 | PK id                     |
|    full_name  |                 | UQ tracking_code  |                 | FK complaint_id           |
| UQ email      |                 | FK user_id        |                 |    old_status             |
|    phone      |                 |    title          |                 |    new_status             |
|    address    |                 |    category       |                 |    remark                 |
|    password_hash                |    location       |                 | FK changed_by -> users.id |
|    role       |                 |    description    |                 |    changed_at             |
|    created_at |                 |    status         |                 +---------------------------+
+---------------+                 |    admin_remarks  |
                                  |    photo_data     |                 +---------------------------+
                                  |    photo_mime     |                 |       user_sessions       |
                                  |    photo_size     |                 +---------------------------+
                                  |    created_at     |                 | PK sid                    |
                                  |    updated_at     |                 |    sess (JSON)            |
                                  +-------------------+                 |    expire                 |
                                                                        +---------------------------+
```

### Design Highlights (Aiven & PostgreSQL 19 Compatible)
* **Standard PostgreSQL Features Only:** Uses `SERIAL`, `TIMESTAMPTZ`, `BYTEA`, `CHECK` constraints, and `CREATE SEQUENCE IF NOT EXISTS`—avoiding version-specific PostgreSQL 19 syntax so deployments to Aiven PostgreSQL work identically.
* **Atomic Tracking Code Generation:** `complaint_tracking_seq` (`nextval`) inside the `DEFAULT` expression prevents duplicate tracking codes even when multiple residents submit simultaneously.
* **Referential Integrity:** Deleting a complaint cascades to its `complaint_status_history` rows (`ON DELETE CASCADE`), while deleting a user sets historical `changed_by` references to `NULL` (`ON DELETE SET NULL`) to preserve audit records.
