-- ============================================================
-- Attendance Report System - MySQL Schema
-- Accenture Footwear & Leather Products Ltd.
-- ============================================================

CREATE DATABASE IF NOT EXISTS attendance_db;
USE attendance_db;

-- Sections / Departments
CREATE TABLE IF NOT EXISTS sections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    unit VARCHAR(50) DEFAULT 'N/A',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Employees
CREATE TABLE IF NOT EXISTS employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    emp_code VARCHAR(20) UNIQUE,
    emp_name VARCHAR(100) NOT NULL,
    section_id INT NOT NULL,
    is_active TINYINT(1) DEFAULT 1,
    joined_date DATE DEFAULT (CURRENT_DATE),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (section_id) REFERENCES sections(id)
);

-- Daily Attendance
-- status: present | absent | leave | late | wh | unprocess | left
CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id INT NOT NULL,
    att_date DATE NOT NULL,
    status ENUM('present','absent','leave','late','wh','unprocess','left') DEFAULT 'present',
    remarks VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_att (employee_id, att_date),
    FOREIGN KEY (employee_id) REFERENCES employees(id)
);

-- Company / Config
CREATE TABLE IF NOT EXISTS company_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_name VARCHAR(200) DEFAULT 'Accenture Footwear & Leather Products Ltd.',
    company_address VARCHAR(300) DEFAULT 'Jhawchar, Hemayetpur, Savar, Dhaka',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO company_config (id, company_name, company_address)
VALUES (1, 'Accenture Footwear & Leather Products Ltd.', 'Jhawchar, Hemayetpur, Savar, Dhaka');

-- Sample Sections
INSERT IGNORE INTO sections (id, name, unit) VALUES
(1,  'Bag Colour',      'N/A'),
(2,  'Bag Cutting',     'N/A'),
(3,  'Bag Line A',      'N/A'),
(4,  'Bag Line B',      'N/A'),
(5,  'Bag Line C',      'N/A'),
(6,  'Bag Line D',      'N/A'),
(7,  'Bag Line E',      'N/A'),
(8,  'Bag Line F',      'N/A'),
(9,  'Bag Line G',      'N/A'),
(10, 'Belt',            'N/A'),
(11, 'Finishing',       'N/A'),
(12, 'Others',          'N/A'),
(13, 'PE Section',      'N/A'),
(14, 'Patch',           'N/A'),
(15, 'Preparation',     'N/A'),
(16, 'Sample Section',  'N/A');
