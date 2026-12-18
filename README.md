# CampusCare - Smart University Complaint & Service Management System

Web Technologies course project. **Stack:** HTML + CSS + vanilla JavaScript (frontend), Node.js + Express (backend), PostgreSQL (database, managed with pgAdmin).

## Folder structure

```
campuscare/
├── package.json
├── .env.example            <- copy to ".env" and fill in
├── database/
│   ├── schema.sql          <- creates all tables
│   ├── seed.sql            <- demo data (users, complaints...)
│   └── setup.js            <- optional: runs both files (npm run db:reset)
├── server/
│   ├── server.js           <- starts Express, mounts routes, error handler
│   ├── db.js               <- PostgreSQL connection pool (reads .env)
│   ├── middleware/         <- auth.js (JWT + roles), upload.js (evidence files)
│   ├── routes/             <- auth, complaints, notifications, admin, meta
│   └── utils/              <- classifier.js (smart classification), notify.js, asyncHandler.js
├── thunder-client/         <- Thunder Client collection + environment
├── public/                 <- the frontend (served by Express)
│   ├── index.html, about.html, contact.html, login.html, register.html
│   ├── app.html            <- one shell for all logged-in pages
│   ├── css/style.css
│   └── js/                 <- common.js, public.js, app.js (router) + views/*.js
```

## Setup

1. **Install Node.js** (LTS) and **PostgreSQL + pgAdmin 4**.
2. **Install dependencies** (inside the project folder):
   ```
   npm install
   ```
3. **Create the database in pgAdmin:** connect to your PostgreSQL server, right-click *Databases* -> *Create* -> *Database*, name it `campuscare` (any name works - just use the same name in `.env`), owner `postgres`, Save.
4. **Create tables and demo data** - choose ONE way:
   - *pgAdmin:* right-click `campuscare` -> *Query Tool*, open `database/schema.sql`, click Execute (lightning icon); then open `database/seed.sql` and Execute.
   - *Terminal:* after step 5, run `npm run db:reset`.
5. **Environment file:** copy `.env.example` to `.env` and set `DB_PASSWORD` (your PostgreSQL password) and a long random `JWT_SECRET`.
6. **Start the server:**
   ```
   npm start
   ```
   Open **http://localhost:3000**

## Demo accounts (password for all: `password123`)

| Role    | Email                    |
|---------|--------------------------|
| Admin   | admin@campuscare.edu     |
| Staff   | ahmed@campuscare.edu (IT), bilal@campuscare.edu (Electrical), sana@campuscare.edu (Maintenance), imran@campuscare.edu (Cleaning) |
| Student | ayesha@student.edu, usman@student.edu, hina@student.edu |

## Feature map (proposal -> where it is)

| Proposal item | Implementation |
|---|---|
| FR-01/02/03 Register, login, roles | `routes/auth.js`, `middleware/auth.js`, `login.html`, `register.html` |
| FR-04 Complaint creation | `POST /api/complaints`, `#/complaints/new` |
| FR-05 Assignment | `PUT /api/complaints/:id/assign` (admin), details page |
| FR-06 Tracking + history | complaint ID `CMP-YYYY-00001`, `complaint_history` table, timeline |
| FR-07 Status management | `PUT /api/complaints/:id/status` (staff/admin) |
| FR-08 Evidence upload | `middleware/upload.js` (images/PDF, 5 MB, content checked) - the file itself is stored **inside PostgreSQL** (BYTEA) and served through a protected API route |
| FR-09 Notifications | `notifications` table, bell icon, `#/notifications` |
| FR-10 Feedback | 1-5 stars + comment after "Resolved"; complaint then becomes "Closed" |
| FR-11 Search & filtering | status, category, department, priority, date, student, text |
| FR-12 Reporting | admin dashboard + Reports page (CSS bar charts) |
| FR-13 Smart classification | `utils/classifier.js`, `POST /api/classify` |
| Admin management | Users, Departments, Categories, Settings pages |
| Security | bcrypt hashing, JWT, role checks on every API route, parameterized SQL, input validation, upload filtering, HTML escaping |

## Decisions where the proposal was silent

- **Tech stack:** vanilla JS + PostgreSQL as required by the assignment instead of React + MySQL in the proposal. Express is used as the lightweight Node.js web layer.
- **Who can register:** only students self-register; the admin creates staff/admin accounts.
- **Status flow:** Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed. Staff may set Under Review / In Progress / Resolved (remarks required for Resolved); admin may set any; giving feedback closes the complaint.
- **Routing:** a complaint goes to its category's default department; staff see complaints of their own department; the admin can reassign to another department/staff.
- **Extra columns:** `users.phone`, `users.is_active`, `complaints.assigned_staff_id`, `complaints.evidence_path`, `notifications.complaint_id`, and a small `settings` table (for the Settings page).
- **Smart classification:** keyword scoring (no external AI service), easy to read and extend in `classifier.js`.
- **Evidence files** are stored in the database (`complaints.evidence_data`), not on disk, and only the owner, the department's staff and admins can download them.
- **Contact page:** validates the form but does not send real email.
- **Charts:** drawn with plain HTML/CSS, no chart library.

## Everything is saved in PostgreSQL

Users (hashed passwords), students, staff, departments, categories, complaints, evidence files, status history,
notifications, feedback and settings are all stored in PostgreSQL. Even the numbers on the home page are read live from the database.
Nothing is kept in files or in the browser except the login token.

## Testing the API with Thunder Client (VS Code)

1. Install the **Thunder Client** extension and start the server (`npm start`).
2. Thunder Client -> **Collections** -> menu (☰) -> **Import** -> select `thunder-client/thunder-collection_CampusCare.json`.
3. **Env** tab -> import `thunder-client/thunder-environment_CampusCare.json` and select it.
   (If the import fails, just create an environment with `baseUrl` = `http://localhost:3000/api` and an empty `token`.)
4. Run **1 Auth -> Login - Admin**. The token is **saved automatically** into the `token` variable
   (Tests tab: "Set env var json.token"). Run *Login - Student* or *Login - Staff* to switch role.
5. All other requests send `Authorization: Bearer {{token}}`. Folders: Auth, Public/Meta, Complaints, Notifications, Admin (36 requests).
   - *Create complaint*: Body -> Form -> choose an image for the `evidence` file field.
   - Expected errors: student token on `/admin/users` -> 403; no token -> 401; invalid data -> 400.
   - `CampusCare.postman_collection.json` is the same collection in Postman format (backup).
