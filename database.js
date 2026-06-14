const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');

const db = new sqlite3.Database(path.join(__dirname, 'monitoring.db'));

// Helper hash SHA-256
function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

// Inisialisasi tabel
db.serialize(() => {
  // Tabel users
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'viewer')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Tabel thresholds (ambang batas suhu)
  db.run(`CREATE TABLE IF NOT EXISTS thresholds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    suhu_min REAL NOT NULL,
    suhu_max REAL NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Tabel calibration (offset untuk ESP32)
  db.run(`CREATE TABLE IF NOT EXISTS calibration (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    offset_suhu REAL DEFAULT 0.0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Tabel sensor_logs
  db.run(`CREATE TABLE IF NOT EXISTS sensor_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    suhu REAL NOT NULL,
    status TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Tabel telegram_config
  db.run(`CREATE TABLE IF NOT EXISTS telegram_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enabled INTEGER DEFAULT 1,
    bot_token TEXT,
    chat_id TEXT
  )`);

  // Insert default admin jika belum ada
  db.get("SELECT id FROM users WHERE username = 'admin'", (err, row) => {
    if (!row) {
      db.run("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
        ['admin', hashPassword('admin123'), 'admin']);
    }
  });

  // Insert default thresholds
  db.get("SELECT id FROM thresholds", (err, row) => {
    if (!row) {
      db.run("INSERT INTO thresholds (suhu_min, suhu_max) VALUES (?, ?)", [20.0, 30.0]);
    }
  });

  // Insert default calibration
  db.get("SELECT id FROM calibration", (err, row) => {
    if (!row) {
      db.run("INSERT INTO calibration (offset_suhu) VALUES (?)", [0.0]);
    }
  });
});

module.exports = { db, hashPassword };
