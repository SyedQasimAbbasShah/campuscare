-- =====================================================================
-- CampusCare - Database schema (PostgreSQL)
-- Run this file first, then seed.sql.
-- WARNING: it drops existing CampusCare tables, so it is safe to re-run
-- while developing but will erase data.
-- =====================================================================

DROP TABLE IF EXISTS feedback, notifications, complaint_history, complaints,
                     staff, students, categories, departments, settings, users CASCADE;

-- All accounts (student / staff / admin) live here.
CREATE TABLE users (
    user_id     SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(150) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,                 -- bcrypt hash, never plain text
    role        VARCHAR(10)  NOT NULL CHECK (role IN ('student', 'staff', 'admin')),
    phone       VARCHAR(25),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,         -- admin can deactivate an account
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
    department_id    SERIAL PRIMARY KEY,
    department_name  VARCHAR(100) UNIQUE NOT NULL,
    description      TEXT
);

-- default_department_id = which department normally handles this category
CREATE TABLE categories (
    category_id           SERIAL PRIMARY KEY,
    category_name         VARCHAR(100) UNIQUE NOT NULL,
    description           TEXT,
    default_department_id INT REFERENCES departments(department_id) ON DELETE SET NULL
);

-- Extra data for users whose role = 'student'
CREATE TABLE students (
    student_id       SERIAL PRIMARY KEY,
    user_id          INT UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    registration_no  VARCHAR(40) UNIQUE NOT NULL,
    department       VARCHAR(80) NOT NULL,              -- the student's academic department
    semester         INT CHECK (semester BETWEEN 1 AND 8)
);

-- Extra data for users whose role = 'staff'
CREATE TABLE staff (
    staff_id       SERIAL PRIMARY KEY,
    user_id        INT UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    department_id  INT NOT NULL REFERENCES departments(department_id),
    designation    VARCHAR(80)
);

CREATE TABLE complaints (
    complaint_id        SERIAL PRIMARY KEY,
    complaint_code      VARCHAR(20) UNIQUE,             -- e.g. CMP-2026-00125
    student_id          INT NOT NULL REFERENCES students(student_id),
    category_id         INT NOT NULL REFERENCES categories(category_id),
    department_id       INT REFERENCES departments(department_id),
    assigned_staff_id   INT REFERENCES staff(staff_id) ON DELETE SET NULL,
    title               VARCHAR(150) NOT NULL,
    description         TEXT NOT NULL,
    location            VARCHAR(150) NOT NULL,
    priority            VARCHAR(10) NOT NULL DEFAULT 'Medium'
                        CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
    status              VARCHAR(15) NOT NULL DEFAULT 'Submitted'
                        CHECK (status IN ('Submitted', 'Under Review', 'Assigned',
                                          'In Progress', 'Resolved', 'Closed')),
    evidence_data       BYTEA,                          -- the uploaded image / PDF itself (optional)
    evidence_type       VARCHAR(60),                    -- e.g. image/png
    evidence_name       VARCHAR(255),                   -- original file name
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- One row for every status change, so students can see the full history.
CREATE TABLE complaint_history (
    history_id    SERIAL PRIMARY KEY,
    complaint_id  INT NOT NULL REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    status        VARCHAR(15) NOT NULL,
    remarks       TEXT,
    updated_by    INT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
    notification_id  SERIAL PRIMARY KEY,
    user_id          INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    complaint_id     INT REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    message          TEXT NOT NULL,
    is_read          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMP NOT NULL DEFAULT NOW()
);

-- A complaint can have at most one feedback (UNIQUE complaint_id).
CREATE TABLE feedback (
    feedback_id   SERIAL PRIMARY KEY,
    complaint_id  INT UNIQUE NOT NULL REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    student_id    INT NOT NULL REFERENCES students(student_id),
    rating        INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment       TEXT,
    created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Simple key/value table for the admin "Settings" page.
CREATE TABLE settings (
    key    VARCHAR(50) PRIMARY KEY,
    value  VARCHAR(255) NOT NULL
);

CREATE INDEX idx_complaints_status     ON complaints(status);
CREATE INDEX idx_complaints_student    ON complaints(student_id);
CREATE INDEX idx_complaints_department ON complaints(department_id);
CREATE INDEX idx_notifications_user    ON notifications(user_id, is_read);
