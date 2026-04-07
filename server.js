require('dotenv').config();
const express = require('express');
const mysql2 = require('mysql2/promise');
const multer = require('multer');
const XLSX = require('xlsx');
const { parse } = require('csv-parse/sync');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Multer (memory storage) ──────────────────────────────────
const upload = multer({ storage: multer.memoryStorage() });

// ── DB Pool ──────────────────────────────────────────────────
const pool = mysql2.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '3306'),
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'attendance_db',
  waitForConnections: true,
  connectionLimit: 10,
});

// ── Helper ───────────────────────────────────────────────────
function pct(part, total) {
  if (!total) return '0.00%';
  return ((part / total) * 100).toFixed(2) + '%';
}

function today() {
  return new Date().toISOString().split('T')[0];
}

// ── ROUTES ───────────────────────────────────────────────────

// GET /api/company
app.get('/api/company', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM company_config WHERE id=1');
  res.json(rows[0] || {});
});

// PUT /api/company
app.put('/api/company', async (req, res) => {
  const { company_name, company_address } = req.body;
  await pool.query(
    'UPDATE company_config SET company_name=?, company_address=? WHERE id=1',
    [company_name, company_address]
  );
  res.json({ success: true });
});

// GET /api/sections
app.get('/api/sections', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM sections ORDER BY unit, name');
  res.json(rows);
});

// POST /api/sections
app.post('/api/sections', async (req, res) => {
  const { name, unit } = req.body;
  const [result] = await pool.query(
    'INSERT INTO sections (name, unit) VALUES (?,?)',
    [name, unit || 'N/A']
  );
  res.json({ id: result.insertId, name, unit: unit || 'N/A' });
});

// GET /api/employees
app.get('/api/employees', async (req, res) => {
  const { section_id } = req.query;
  let sql = `SELECT e.*, s.name as section_name, s.unit
             FROM employees e JOIN sections s ON e.section_id = s.id
             WHERE e.is_active=1`;
  const params = [];
  if (section_id) { sql += ' AND e.section_id=?'; params.push(section_id); }
  sql += ' ORDER BY s.name, e.emp_name';
  const [rows] = await pool.query(sql, params);
  res.json(rows);
});

// POST /api/employees  — adds to total_strength + marks present for today
app.post('/api/employees', async (req, res) => {
  const { emp_code, emp_name, section_id, att_date, status } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO employees (emp_code, emp_name, section_id) VALUES (?,?,?)',
      [emp_code || null, emp_name, section_id]
    );
    const empId = result.insertId;
    const dateToUse = att_date || today();
    const statusToUse = status || 'present';
    await conn.query(
      'INSERT IGNORE INTO attendance (employee_id, att_date, status) VALUES (?,?,?)',
      [empId, dateToUse, statusToUse]
    );
    await conn.commit();
    res.json({ success: true, employee_id: empId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// DELETE /api/employees/:id
app.delete('/api/employees/:id', async (req, res) => {
  await pool.query('UPDATE employees SET is_active=0 WHERE id=?', [req.params.id]);
  res.json({ success: true });
});

// GET /api/attendance?date=YYYY-MM-DD
app.get('/api/attendance', async (req, res) => {
  const date = req.query.date || today();
  // For each active employee on this date, if no attendance row exists → treated as absent
  const [rows] = await pool.query(`
    SELECT
      s.id         AS section_id,
      s.name       AS section_name,
      s.unit,
      COUNT(e.id)  AS total_strength,
      SUM(CASE WHEN COALESCE(a.status,'absent')='present'   THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN COALESCE(a.status,'absent')='absent'    THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN COALESCE(a.status,'absent')='leave'     THEN 1 ELSE 0 END) AS leave_count,
      SUM(CASE WHEN COALESCE(a.status,'absent')='late'      THEN 1 ELSE 0 END) AS late,
      SUM(CASE WHEN COALESCE(a.status,'absent')='wh'        THEN 1 ELSE 0 END) AS wh,
      SUM(CASE WHEN COALESCE(a.status,'absent')='unprocess' THEN 1 ELSE 0 END) AS unprocess,
      SUM(CASE WHEN COALESCE(a.status,'absent')='left'      THEN 1 ELSE 0 END) AS emp_left
    FROM sections s
    LEFT JOIN employees e ON e.section_id = s.id AND e.is_active=1
    LEFT JOIN attendance a ON a.employee_id = e.id AND a.att_date = ?
    GROUP BY s.id, s.name, s.unit
    HAVING total_strength > 0
    ORDER BY s.unit, s.name
  `, [date]);

  const data = rows.map(r => ({
    ...r,
    pct_present:   pct(r.present,    r.total_strength),
    pct_absent:    pct(r.absent,     r.total_strength),
    pct_leave:     pct(r.leave_count,r.total_strength),
    pct_late:      pct(r.late,       r.total_strength),
    pct_wh:        pct(r.wh,         r.total_strength),
    pct_unprocess: pct(r.unprocess,  r.total_strength),
    pct_left:      pct(r.emp_left,   r.total_strength),
  }));

  res.json({ date, rows: data });
});

// POST /api/attendance/bulk  — update/set status for employee on a date
app.post('/api/attendance/bulk', async (req, res) => {
  const { records } = req.body; // [{employee_id, att_date, status}]
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const rec of records) {
      await conn.query(
        `INSERT INTO attendance (employee_id, att_date, status)
         VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE status=VALUES(status)`,
        [rec.employee_id, rec.att_date, rec.status]
      );
    }
    await conn.commit();
    res.json({ success: true, updated: records.length });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// POST /api/upload  — Excel or CSV upload
// Expected columns (case-insensitive):
//   emp_code, emp_name, section, unit, status, date
app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ext = path.extname(req.file.originalname).toLowerCase();
  let records = [];

  try {
    if (ext === '.csv') {
      const text = req.file.buffer.toString('utf8');
      records = parse(text, { columns: true, skip_empty_lines: true, trim: true });
    } else if (ext === '.xlsx' || ext === '.xls') {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      records = XLSX.utils.sheet_to_json(ws, { defval: '' });
    } else {
      return res.status(400).json({ error: 'Unsupported file type. Use .xlsx or .csv' });
    }

    // Normalize keys to lowercase
    records = records.map(r => {
      const norm = {};
      for (const k in r) norm[k.toLowerCase().trim()] = String(r[k]).trim();
      return norm;
    });

    const conn = await pool.getConnection();
    let inserted = 0, updated = 0, errors = [];

    try {
      await conn.beginTransaction();

      for (const rec of records) {
        const empName  = rec['emp_name'] || rec['name'] || '';
        const empCode  = rec['emp_code'] || rec['code'] || null;
        const secName  = rec['section']  || rec['section_name'] || '';
        const unitName = rec['unit']     || 'N/A';
        const status   = rec['status']   || 'present';
        const attDate  = rec['date']     || rec['att_date'] || today();

        if (!empName || !secName) {
          errors.push(`Skipped row — missing emp_name or section: ${JSON.stringify(rec)}`);
          continue;
        }

        // Upsert section
        let [secRows] = await conn.query(
          'SELECT id FROM sections WHERE name=? AND unit=?', [secName, unitName]
        );
        let secId;
        if (secRows.length) {
          secId = secRows[0].id;
        } else {
          const [sr] = await conn.query(
            'INSERT INTO sections (name,unit) VALUES (?,?)', [secName, unitName]
          );
          secId = sr.insertId;
        }

        // Upsert employee
        let [empRows] = await conn.query(
          'SELECT id FROM employees WHERE emp_name=? AND section_id=?', [empName, secId]
        );
        let empId;
        if (empRows.length) {
          empId = empRows[0].id;
          updated++;
        } else {
          const [er] = await conn.query(
            'INSERT INTO employees (emp_code, emp_name, section_id) VALUES (?,?,?)',
            [empCode, empName, secId]
          );
          empId = er.insertId;
          inserted++;
        }

        // Upsert attendance
        await conn.query(
          `INSERT INTO attendance (employee_id, att_date, status) VALUES (?,?,?)
           ON DUPLICATE KEY UPDATE status=VALUES(status)`,
          [empId, attDate, status]
        );
      }

      await conn.commit();
      res.json({ success: true, inserted, updated, errors });
    } catch (err) {
      await conn.rollback();
      res.status(500).json({ error: err.message });
    } finally {
      conn.release();
    }
  } catch (parseErr) {
    res.status(400).json({ error: 'File parse error: ' + parseErr.message });
  }
});

// Fallback → index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✅  Attendance server running at http://localhost:${PORT}`);
});
