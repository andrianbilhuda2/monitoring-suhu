const { role } = checkAuth();
if (role !== 'admin') {
  alert('Halaman ini hanya untuk admin!');
  window.location.href = '/dashboard.html';
}
renderNavbar(role, 'telegram_config');

async function loadTelegramConfig() {
  try {
    const res = await fetch('/api/telegram/config');
    const data = await res.json();
    document.getElementById('telegramEnabled').checked = data.enabled;
    document.getElementById('botToken').value = data.bot_token || '';
    document.getElementById('chatId').value = data.chat_id || '';
  } catch(e) {
    console.error('Gagal load config:', e);
  }
}

document.getElementById('saveTelegramConfig').addEventListener('click', async () => {
  const enabled = document.getElementById('telegramEnabled').checked;
  const bot_token = document.getElementById('botToken').value.trim();
  const chat_id = document.getElementById('chatId').value.trim();
  
  if (!bot_token || !chat_id) {
    alert('Bot token dan Chat ID harus diisi (atau kosongkan semua untuk menonaktifkan)');
    return;
  }
  
  const res = await fetch('/api/telegram/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled, bot_token, chat_id })
  });
  const result = await res.json();
  if (result.success) {
    alert('Konfigurasi Telegram berhasil disimpan!');
  } else {
    alert('Gagal menyimpan: ' + result.error);
  }
});

loadTelegramConfig();
