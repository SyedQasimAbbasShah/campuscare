-- =====================================================================
-- CampusCare - Sample data. Run AFTER schema.sql.
-- Every demo account uses the password:  password123
-- (the long string below is its bcrypt hash)
-- =====================================================================

INSERT INTO settings (key, value) VALUES
  ('site_name', 'CampusCare'),
  ('allow_registration', 'true'),
  ('contact_email', 'support@campuscare.edu');

INSERT INTO departments (department_id, department_name, description) VALUES
  (1, 'IT',             'Networks, Wi-Fi, computer labs and software'),
  (2, 'Electrical',     'Power supply, lighting, fans and air conditioners'),
  (3, 'Maintenance',    'Buildings, classrooms, furniture and plumbing'),
  (4, 'Administration', 'General administration and academic matters'),
  (5, 'Library',        'Library facilities and services'),
  (6, 'Transport',      'University buses and routes'),
  (7, 'Security',       'Campus safety and security'),
  (8, 'Cleaning',       'Cleanliness of classrooms, corridors and washrooms');

INSERT INTO categories (category_id, category_name, description, default_department_id) VALUES
  (1,  'Internet',                 'Wi-Fi and network problems',            1),
  (2,  'Computer Lab',             'Lab computers, projectors, software',   1),
  (3,  'Electricity',              'Power, lights, fans, AC',               2),
  (4,  'Classroom & Furniture',    'Classrooms, chairs, desks, plumbing',   3),
  (5,  'Cleanliness & Washrooms',  'Cleaning and washroom issues',          8),
  (6,  'Transport',                'University bus service',                6),
  (7,  'Security',                 'Safety and security concerns',          7),
  (8,  'Library',                  'Library books and facilities',          5),
  (9,  'Administration',           'Academic and administrative matters',   4),
  (10, 'Other',                    'Anything that does not fit above',      4);

-- Users: 1 admin, 2-5 staff, 6-8 students
INSERT INTO users (user_id, name, email, password, role, phone, created_at) VALUES
  (1, 'System Admin',  'admin@campuscare.edu',  '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'admin',   '0300-0000001', '2026-07-01'),
  (2, 'Ahmed Raza',    'ahmed@campuscare.edu',  '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'staff',   '0300-0000002', '2026-07-01'),
  (3, 'Bilal Khan',    'bilal@campuscare.edu',  '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'staff',   '0300-0000003', '2026-07-01'),
  (4, 'Sana Malik',    'sana@campuscare.edu',   '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'staff',   '0300-0000004', '2026-07-01'),
  (5, 'Imran Shah',    'imran@campuscare.edu',  '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'staff',   '0300-0000005', '2026-07-01'),
  (6, 'Ayesha Khan',   'ayesha@student.edu',    '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'student', '0301-1111111', '2026-07-15'),
  (7, 'Usman Tariq',   'usman@student.edu',     '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'student', '0301-2222222', '2026-07-15'),
  (8, 'Hina Malik',    'hina@student.edu',      '$2b$10$aeSMGz4v.VpJONISGHIsSu6eYlWjj7kxExb6nSyTvPCiZtjiNYFT2', 'student', '0301-3333333', '2026-07-16');

INSERT INTO staff (staff_id, user_id, department_id, designation) VALUES
  (1, 2, 1, 'Network Engineer'),
  (2, 3, 2, 'Electrician'),
  (3, 4, 3, 'Maintenance Supervisor'),
  (4, 5, 8, 'Cleaning Supervisor');

INSERT INTO students (student_id, user_id, registration_no, department, semester) VALUES
  (1, 6, 'FA23-BCS-001', 'Computer Science',      5),
  (2, 7, 'FA23-BSE-014', 'Software Engineering',  5),
  (3, 8, 'FA24-BAI-007', 'Artificial Intelligence', 3);

-- Complaints (dates are spread over several months so the monthly chart has data)
INSERT INTO complaints
  (complaint_id, complaint_code, student_id, category_id, department_id, assigned_staff_id,
   title, description, location, priority, status, created_at, updated_at) VALUES
  (1, 'CMP-2026-00001', 1, 1, 1, 1, 'Wi-Fi not working in CS lab',
      'The Wi-Fi has been down in the computer lab since Monday. We cannot access online resources.',
      'CS Lab 2', 'Medium', 'In Progress', '2026-12-01 09:30', '2026-12-02 11:00'),
  (2, 'CMP-2026-00002', 2, 3, 2, 2, 'Ceiling fan not working in Room 12',
      'The ceiling fan in Room 12 stopped working and the classroom gets very hot.',
      'Block A, Room 12', 'Medium', 'Closed', '2026-11-15 10:00', '2026-11-18 15:30'),
  (3, 'CMP-2026-00003', 1, 2, 1, 1, 'Projector broken in Room 5',
      'The projector in Room 5 shows a blank screen, so lectures cannot use slides.',
      'Block B, Room 5', 'Medium', 'Resolved', '2026-11-20 08:45', '2026-11-22 12:00'),
  (4, 'CMP-2026-00004', 3, 4, 3, 3, 'Broken chairs in classroom',
      'Several chairs in the classroom are broken and unsafe to sit on.',
      'Block C, Room 3', 'Low', 'Assigned', '2026-12-05 13:15', '2026-12-06 09:00'),
  (5, 'CMP-2026-00005', 2, 5, 8, NULL, 'Washrooms are not being cleaned',
      'The washrooms near the cafeteria have not been cleaned for several days.',
      'Cafeteria washrooms', 'High', 'Under Review', '2026-12-08 12:00', '2026-12-09 10:20'),
  (6, 'CMP-2026-00006', 3, 3, 2, NULL, 'Sparks from electric switch board in lab',
      'There are sparks coming from the switch board in the lab. This is a fire danger.',
      'Electronics Lab', 'Urgent', 'Submitted', '2026-12-10 14:40', '2026-12-10 14:40'),
  (7, 'CMP-2026-00007', 2, 8, 5, NULL, 'Library air conditioner not working',
      'The air conditioner on the library first floor is not cooling at all.',
      'Library, 1st floor', 'Medium', 'Submitted', '2026-10-20 11:10', '2026-10-20 11:10'),
  (8, 'CMP-2026-00008', 1, 6, 6, NULL, 'University bus arrives late every day',
      'The Route 4 bus has been arriving 30 minutes late for the whole week.',
      'Route 4 bus', 'Low', 'Submitted', '2026-09-18 07:50', '2026-09-18 07:50'),
  (9, 'CMP-2026-00009', 3, 4, 3, 3, 'Water leakage in corridor',
      'Water is leaking from the ceiling in the corridor and the floor is slippery.',
      'Block A corridor', 'High', 'Closed', '2026-08-25 09:00', '2026-08-28 16:00');

SELECT setval('complaints_complaint_id_seq', 9);

INSERT INTO complaint_history (complaint_id, status, remarks, updated_by, updated_at) VALUES
  (1, 'Submitted',    'Complaint submitted',                       6, '2026-12-01 09:30'),
  (1, 'Assigned',     'Assigned to IT - Ahmed Raza',               1, '2026-12-01 14:00'),
  (1, 'In Progress',  'Router in the lab is being replaced',       2, '2026-12-02 11:00'),
  (2, 'Submitted',    'Complaint submitted',                       7, '2026-11-15 10:00'),
  (2, 'Assigned',     'Assigned to Electrical - Bilal Khan',       1, '2026-11-15 12:00'),
  (2, 'Resolved',     'Fan capacitor replaced, fan works now',     3, '2026-11-17 13:00'),
  (2, 'Closed',       'Feedback received',                         7, '2026-11-18 15:30'),
  (3, 'Submitted',    'Complaint submitted',                       6, '2026-11-20 08:45'),
  (3, 'Assigned',     'Assigned to IT - Ahmed Raza',               1, '2026-11-20 10:00'),
  (3, 'Resolved',     'Projector cable was loose, fixed',          2, '2026-11-22 12:00'),
  (4, 'Submitted',    'Complaint submitted',                       8, '2026-12-05 13:15'),
  (4, 'Assigned',     'Assigned to Maintenance - Sana Malik',      1, '2026-12-06 09:00'),
  (5, 'Submitted',    'Complaint submitted',                       7, '2026-12-08 12:00'),
  (5, 'Under Review', 'Complaint is being reviewed',               1, '2026-12-09 10:20'),
  (6, 'Submitted',    'Complaint submitted',                       8, '2026-12-10 14:40'),
  (7, 'Submitted',    'Complaint submitted',                       7, '2026-10-20 11:10'),
  (8, 'Submitted',    'Complaint submitted',                       6, '2026-09-18 07:50'),
  (9, 'Submitted',    'Complaint submitted',                       8, '2026-08-25 09:00'),
  (9, 'Assigned',     'Assigned to Maintenance - Sana Malik',      1, '2026-08-25 11:00'),
  (9, 'Resolved',     'Leak sealed and ceiling repaired',          4, '2026-08-27 14:00'),
  (9, 'Closed',       'Feedback received',                         8, '2026-08-28 16:00');

INSERT INTO feedback (complaint_id, student_id, rating, comment, created_at) VALUES
  (2, 2, 5, 'Fixed quickly, thank you!',                '2026-11-18 15:30'),
  (9, 3, 4, 'Good work, but it took two days.',         '2026-08-28 16:00');

INSERT INTO notifications (user_id, complaint_id, message, is_read, created_at) VALUES
  (6, 1, 'Your complaint CMP-2026-00001 is now In Progress.',                      FALSE, '2026-12-02 11:00'),
  (6, 3, 'Your complaint CMP-2026-00003 has been resolved. Please give feedback.', FALSE, '2026-11-22 12:00'),
  (8, 4, 'Your complaint CMP-2026-00004 was assigned to Maintenance.',             FALSE, '2026-12-06 09:00'),
  (1, 6, 'New complaint CMP-2026-00006 (Urgent) was submitted.',                   FALSE, '2026-12-10 14:40'),
  (3, 6, 'New complaint CMP-2026-00006 (Urgent) was submitted to your department.', FALSE, '2026-12-10 14:40');

-- Keep the auto-increment counters ahead of the manually inserted ids
SELECT setval('users_user_id_seq', 8);
SELECT setval('departments_department_id_seq', 8);
SELECT setval('categories_category_id_seq', 10);
SELECT setval('students_student_id_seq', 3);
SELECT setval('staff_staff_id_seq', 4);
