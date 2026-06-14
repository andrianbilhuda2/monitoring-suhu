const TelegramBot = require('node-telegram-bot-api');
const { db } = require('./database');

let bot = null;
let enabled = true;
let lastStatus = null;
let lastRateAlert = 0;

function initTelegram() {
  db.get("SELECT enabled, bot_token, chat_id FROM telegram_config WHERE id = 1", (err, row) => {
    if (row && row.bot_token && row.chat_id) {
      enabled = row.enabled === 1;
      try {
        bot = new TelegramBot(row.bot_token, { polling: false });
        console.log('Telegram bot siap');
      } catch(e) { console.error('Telegram init error:', e); }
    } else {
      console.log('Telegram belum dikonfigurasi. Fitur notifikasi nonaktif.');
    }
  });
}

async function sendTelegramMessage(message) {
  if (!enabled || !bot) return;
  db.get("SELECT chat_id FROM telegram_config WHERE id = 1", (err, row) => {
    if (row && row.chat_id) {
      bot.sendMessage(row.chat_id, message).catch(e => console.error('Telegram send error:', e));
    }
  });
}

function notifyStatusChange(newStatus, suhu, min, max) {
  if (newStatus === lastStatus) return;
  lastStatus = newStatus;
  let msg = `🌡️ *Status Suhu Berubah*\nNilai: ${suhu}°C\nBatas ideal: ${min}°C - ${max}°C\nStatus: ${newStatus}`;
  sendTelegramMessage(msg);
}

function notifyRateOfChange(rate, suhu) {
  const now = Date.now();
  if (now - lastRateAlert < 60000) return;
  lastRateAlert = now;
  let direction = rate > 0 ? 'naik' : 'turun';
  sendTelegramMessage(`⚠️ *Peringatan Laju Perubahan Suhu*\nPerubahan ${Math.abs(rate).toFixed(2)}°C/menit (${direction})\nNilai saat ini: ${suhu}°C`);
}

module.exports = { initTelegram, sendTelegramMessage, notifyStatusChange, notifyRateOfChange };
