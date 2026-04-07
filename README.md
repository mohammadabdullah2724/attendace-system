# 📋 Daily Attendance Report System
**Accenture Footwear & Leather Products Ltd.**

A full-stack web app to manage and view daily section-wise attendance — matching the layout of your existing report.

---

## 🚀 Quick Setup

### 1. Install Node.js
Download from https://nodejs.org (v18+ recommended)

### 2. Setup MySQL Database
```sql
-- Run schema.sql in your MySQL client (MySQL Workbench / phpMyAdmin / CLI)
mysql -u root -p < schema.sql
```

### 3. Configure Environment
```bash
cp .env.example .env
# Edit .env with your MySQL credentials
```

### 4. Install Dependencies & Start
```bash
npm install
npm start
```

Open browser → **http://localhost:3000**

---

## 📌 Features

| Feature | Description |
|---------|-------------|
| 📊 Report View | Exact layout matching your report — section-wise, unit-grouped |
| ➕ Add Employee | Instantly adds to **Total Strength** + marks attendance for that day |
| 📂 Upload Excel/CSV | Bulk import employees and attendance data |
| 🖨️ Print | Clean print layout — hides controls, shows only the report |
| 📅 Date Picker | Load report for any date |

---

## 📂 CSV / Excel Upload Format

Your file must have these columns (first row = headers):

| Column | Required | Example |
|--------|----------|---------|
| `emp_name` | ✅ Yes | Rahim Uddin |
| `section` | ✅ Yes | Bag Cutting |
| `emp_code` | No | EMP-001 |
| `unit` | No | N/A |
| `status` | No | present |
| `date` | No | 2026-04-07 |

**Status values:** `present`, `absent`, `leave`, `late`, `wh`, `unprocess`, `left`

---

## 🗄️ Database Tables

```
sections       — id, name, unit
employees      — id, emp_code, emp_name, section_id, is_active
attendance     — id, employee_id, att_date, status
company_config — company_name, company_address
```

---

## 🔧 API Endpoints

| Method | URL | Description |
|--------|-----|-------------|
| GET | `/api/attendance?date=YYYY-MM-DD` | Get report for a date |
| POST | `/api/employees` | Add new employee |
| POST | `/api/upload` | Upload Excel/CSV |
| GET | `/api/sections` | List all sections |
| POST | `/api/sections` | Add a section |
| GET | `/api/company` | Get company info |
| PUT | `/api/company` | Update company info |

---

## 📁 Project Structure
```
attendance-system/
├── server.js          ← Express backend + all API routes
├── schema.sql         ← MySQL schema (run once)
├── package.json
├── .env.example       ← Copy to .env and fill in DB credentials
└── public/
    └── index.html     ← Frontend (report + modals)
```
