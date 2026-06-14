// public/shared.js
function checkAuth() {
  const role = localStorage.getItem('role');
  const username = localStorage.getItem('username');
  if (!role) window.location.href = '/login.html';
  return { role, username };
}

// ========== TEMA GELAP/TERANG OTOMATIS ==========
function applyTimeBasedTheme() {
  const now = new Date();
  const hours = now.getHours();
  const isNight = (hours >= 18 || hours < 6);
  if (isNight) {
    document.body.classList.add('theme-dark');
  } else {
    document.body.classList.remove('theme-dark');
  }
  localStorage.setItem('themeAuto', isNight ? 'dark' : 'light');
}

function toggleTheme() {
  const body = document.body;
  if (body.classList.contains('theme-dark')) {
    body.classList.remove('theme-dark');
    localStorage.setItem('themeManual', 'light');
    localStorage.removeItem('themeAuto');
  } else {
    body.classList.add('theme-dark');
    localStorage.setItem('themeManual', 'dark');
    localStorage.removeItem('themeAuto');
  }
}

function initTheme() {
  const manualTheme = localStorage.getItem('themeManual');
  if (manualTheme === 'dark') {
    document.body.classList.add('theme-dark');
  } else if (manualTheme === 'light') {
    document.body.classList.remove('theme-dark');
  } else {
    applyTimeBasedTheme();
    setInterval(applyTimeBasedTheme, 60000); // update setiap menit
  }
}

// Panggil initTheme saat halaman dimuat
initTheme();

function renderNavbar(role, currentPage) {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;
  
  let linksHtml = '';
  
  if (currentPage === 'dashboard') {
    if (role === 'admin') {
      linksHtml += `<a href="/calibration.html">⚙️ Kalibrasi</a>`;
      linksHtml += `<a href="/users.html">👥 Manajemen User</a>`;
      linksHtml += `<a href="/telegram_config.html">🤖 Telegram Config</a>`;
    }
    linksHtml += `<button id="logoutBtn">🚪 Logout</button>`;
    linksHtml += `<button id="themeToggleBtn" style="background:rgba(0,0,0,0.3);">🌓 Mode</button>`;
  } else {
    linksHtml += `<a href="/dashboard.html">🏠 Kembali ke Dashboard</a>`;
  }
  
  const username = localStorage.getItem('username');
  const roleUser = localStorage.getItem('role');
  const userInfoHtml = `<div class="user-info">👤 ${username} <span class="role-badge">(${roleUser})</span></div>`;
  
  navbar.innerHTML = `
    <div class="navbar-links">${linksHtml}</div>
    ${userInfoHtml}
  `;
  
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.clear();
      window.location.href = '/login.html';
    });
  }
  
  const themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
  }
}

async function apiCall(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers }
  });
  return res.json();
}

// ========== AVATAR ANIMATION (Avatar The Last Airbender) ==========
function initAvatarAnimation() {
  // Cegah duplikasi
  if (document.querySelector('.avatar-container')) return;
  
  const avatarDiv = document.createElement('div');
  avatarDiv.className = 'avatar-container';
  avatarDiv.innerHTML = `
    <div class="avatar-character">🧑‍🦲🌬️</div>
    <div class="element element-water">💧</div>
    <div class="element element-fire">🔥</div>
    <div class="element element-earth">🪨</div>
    <div class="element element-air">💨</div>
  `;
  document.body.appendChild(avatarDiv);
  
  // Variasi waktu animasi agar lebih hidup
  const elements = document.querySelectorAll('.element');
  elements.forEach(el => {
    const duration = Math.random() * 2 + 2; // 2-4 detik
    const delay = Math.random() * 5;
    el.style.animationDuration = `${duration}s`;
    el.style.animationDelay = `${delay}s`;
  });
}

// Panggil saat halaman selesai dimuat
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAvatarAnimation);
} else {
  initAvatarAnimation();
}
