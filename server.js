const express = require('express');
const cors = require('cors');
const path = require('path');
const { db, hashPassword } = require('./database');
const { initTelegram, notifyStatusChange, notifyRateOfChange } = require('./telegram');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

initTelegram();

// ---------- Variabel kontrol simulasi ----------
let simulationEnabled = false;
let lastSimulatedSuhu = 25.0;
let lastESPDataTime = Date.now();
let thresholdsCache = { suhu_min: 20, suhu_max: 30 };
let simulationHistory = [];
const MAX_SIMULATION_HISTORY = 200;

function generateSimulationData() {
  const base = 25.0;
  const variation = Math.sin(Date.now() / 10000) * 2;
  return base + variation;
}

setInterval(() => {
  if (simulationEnabled) {
    lastSimulatedSuhu = generateSimulationData();
    let status = 'NORMAL';
    if (lastSimulatedSuhu < thresholdsCache.suhu_min) status = 'RENDAH';
    else if (lastSimulatedSuhu > thresholdsCache.suhu_max) status = 'TINGGI';
    simulationHistory.push({ suhu: lastSimulatedSuhu, status, timestamp: new Date().toISOString() });
    if (simulationHistory.length > MAX_SIMULATION_HISTORY) simulationHistory.shift();
    console.log(`Simulasi: ${lastSimulatedSuhu.toFixed(2)}°C (memori)`);
  }
}, 5000);

setInterval(() => {
  db.get("SELECT suhu_min, suhu_max FROM thresholds ORDER BY id DESC LIMIT 1", (err, row) => {
    if (row) thresholdsCache = row;
  });
}, 60000);

let lastSuhu = null;
let lastTimestamp = null;

async function processSensorData(suhu) {
  const min = thresholdsCache.suhu_min;
  const max = thresholdsCache.suhu_max;
  let status = 'NORMAL';
  if (suhu < min) status = 'RENDAH';
  else if (suhu > max) status = 'TINGGI';
  
  db.run("INSERT INTO sensor_logs (suhu, status) VALUES (?, ?)", [suhu, status], function(err) {
    if (err) console.error('Gagal simpan log:', err);
  });
  
  notifyStatusChange(status, suhu, min, max);
  
  const now = Date.now();
  if (lastSuhu !== null && lastTimestamp !== null) {
    const dt = (now - lastTimestamp) / 60000;
    if (dt > 0) {
      const rate = (suhu - lastSuhu) / dt;
      if (Math.abs(rate) > 0.5) {
        notifyRateOfChange(rate, suhu);
      }
    }
  }
  lastSuhu = suhu;
  lastTimestamp = now;
}

// ========== API ENDPOINTS ==========

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const hash = hashPassword(password);
  db.get("SELECT id, username, role FROM users WHERE username = ? AND password_hash = ?", [username, hash], (err, user) => {
    if (user) {
      res.json({ success: true, role: user.role, username: user.username });
    } else {
      res.status(401).json({ success: false, message: 'Username atau password salah' });
    }
  });
});

// User management
app.get('/api/users', (req, res) => {
  db.all("SELECT id, username, role, created_at FROM users", [], (err, rows) => {
    res.json(rows);
  });
});
app.post('/api/users', (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || password.length < 4) {
    return res.status(400).json({ error: 'Password minimal 4 karakter' });
  }
  const hash = hashPassword(password);
  db.run("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)", [username, hash, role], function(err) {
    if (err) return res.status(400).json({ error: 'Username sudah ada' });
    res.json({ success: true, id: this.lastID });
  });
});
app.put('/api/users/:id', (req, res) => {
  const { username, password, role } = req.body;
  if (password) {
    const hash = hashPassword(password);
    db.run("UPDATE users SET username = ?, password_hash = ?, role = ? WHERE id = ?", [username, hash, role, req.params.id]);
  } else {
    db.run("UPDATE users SET username = ?, role = ? WHERE id = ?", [username, role, req.params.id]);
  }
  res.json({ success: true });
});
app.delete('/api/users/:id', (req, res) => {
  db.run("DELETE FROM users WHERE id = ? AND role != 'admin'", [req.params.id], function(err) {
    if (this.changes === 0) return res.status(400).json({ error: 'Tidak bisa menghapus admin atau user tidak ditemukan' });
    res.json({ success: true });
  });
});

// Thresholds
app.get('/api/thresholds', (req, res) => {
  res.json(thresholdsCache);
});
app.post('/api/thresholds', (req, res) => {
  const { suhu_min, suhu_max } = req.body;
  db.run("INSERT INTO thresholds (suhu_min, suhu_max) VALUES (?, ?)", [suhu_min, suhu_max], (err) => {
    if (!err) {
      thresholdsCache = { suhu_min, suhu_max };
      res.json({ success: true });
    } else {
      res.status(500).json({ error: err.message });
    }
  });
});

// Calibration
app.get('/api/calibration', (req, res) => {
  db.get("SELECT offset_suhu FROM calibration ORDER BY id DESC LIMIT 1", (err, row) => {
    res.json({ offset: row ? row.offset_suhu : 0 });
  });
});
app.post('/api/calibration', async (req, res) => {
  const { offset, esp_ip } = req.body;
  db.run("INSERT INTO calibration (offset_suhu) VALUES (?)", [offset]);
  if (esp_ip) {
    const axios = require('axios');
    try {
      await axios.post(`http://${esp_ip}/api/calibration`, { offset });
      res.json({ success: true, sentToESP: true });
    } catch(e) {
      res.json({ success: true, sentToESP: false });
    }
  } else {
    res.json({ success: true });
  }
});

// Sensor data from ESP32
app.post('/api/sensors', (req, res) => {
  const { suhu } = req.body;
  if (suhu === undefined) return res.status(400).json({ error: 'Missing suhu' });
  if (simulationEnabled) {
    simulationEnabled = false;
    console.log('Simulasi dimatikan karena ESP32 mengirim data nyata');
  }
  lastESPDataTime = Date.now();
  db.get("SELECT offset_suhu FROM calibration ORDER BY id DESC LIMIT 1", (err, row) => {
    const offset = row ? row.offset_suhu : 0;
    const correctedSuhu = suhu + offset;
    processSensorData(correctedSuhu);
    res.json({ status: 'ok' });
  });
});

// Latest sensor data
app.get('/api/sensors/latest', (req, res) => {
  if (simulationEnabled) {
    let status = 'NORMAL';
    if (lastSimulatedSuhu < thresholdsCache.suhu_min) status = 'RENDAH';
    else if (lastSimulatedSuhu > thresholdsCache.suhu_max) status = 'TINGGI';
    return res.json({
      latest: { suhu: lastSimulatedSuhu, status, timestamp: new Date().toISOString() },
      simulationMode: true,
      lastESPData: lastESPDataTime
    });
  } else {
    db.get("SELECT suhu, status, timestamp FROM sensor_logs ORDER BY timestamp DESC LIMIT 1", (err, row) => {
      const isOffline = (Date.now() - lastESPDataTime > 30000);
      res.json({
        latest: row || { suhu: 0, status: 'NORMAL', timestamp: new Date() },
        simulationMode: isOffline ? true : false,
        lastESPData: lastESPDataTime
      });
    });
  }
});

// History (with simulation memory)
app.get('/api/sensors/history', (req, res) => {
  if (simulationEnabled) {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const start = (page - 1) * limit;
    const end = start + limit;
    const data = simulationHistory.slice().reverse().slice(start, end);
    const total = simulationHistory.length;
    res.json({ data: data, total: total, page: page, totalPages: Math.ceil(total / limit) });
  } else {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const offset = (page - 1) * limit;
    db.all("SELECT id, suhu, status, timestamp FROM sensor_logs ORDER BY timestamp DESC LIMIT ? OFFSET ?", [limit, offset], (err, rows) => {
      db.get("SELECT COUNT(*) as total FROM sensor_logs", (err, count) => {
        res.json({ data: rows, total: count.total, page, totalPages: Math.ceil(count.total / limit) });
      });
    });
  }
});

// Chart data
app.get('/api/sensors/chart', (req, res) => {
  if (simulationEnabled) {
    const lastTen = simulationHistory.slice(-10).reverse();
    res.json(lastTen);
  } else {
    db.all("SELECT suhu, timestamp FROM sensor_logs ORDER BY timestamp DESC LIMIT 10", (err, rows) => {
      res.json(rows.reverse());
    });
  }
});

// Delete all history
app.delete('/api/sensors/history', (req, res) => {
  db.run("DELETE FROM sensor_logs");
  res.json({ success: true });
});

// Telegram status toggle
app.get('/api/telegram/status', (req, res) => {
  db.get("SELECT enabled FROM telegram_config WHERE id = 1", (err, row) => {
    res.json({ enabled: row ? row.enabled === 1 : true });
  });
});
app.post('/api/telegram/toggle', (req, res) => {
  const { enabled } = req.body;
  db.run("UPDATE telegram_config SET enabled = ? WHERE id = 1", [enabled ? 1 : 0]);
  res.json({ success: true });
});

// ========== TELEGRAM CONFIGURATION (ADMIN) ==========
app.get('/api/telegram/config', (req, res) => {
  db.get("SELECT id, enabled, bot_token, chat_id FROM telegram_config WHERE id = 1", (err, row) => {
    if (!row) {
      db.run("INSERT INTO telegram_config (id, enabled, bot_token, chat_id) VALUES (1, 1, '', '')");
      res.json({ enabled: true, bot_token: '', chat_id: '' });
    } else {
      res.json({ enabled: row.enabled === 1, bot_token: row.bot_token, chat_id: row.chat_id });
    }
  });
});

app.post('/api/telegram/config', (req, res) => {
  const { enabled, bot_token, chat_id } = req.body;
  db.run(`UPDATE telegram_config SET enabled = ?, bot_token = ?, chat_id = ? WHERE id = 1`, 
    [enabled ? 1 : 0, bot_token, chat_id], function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        const { initTelegram } = require('./telegram');
        initTelegram();
        res.json({ success: true });
      }
    });
});

// Simulation control
app.get('/api/simulation/status', (req, res) => {
  res.json({ simulationEnabled });
});
app.post('/api/simulation/toggle', (req, res) => {
  const { enabled } = req.body;
  simulationEnabled = enabled;
  if (enabled) simulationHistory = [];
  res.json({ success: true, simulationEnabled });
});

// Root
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
