const { role, username } = checkAuth();
renderNavbar(role, 'dashboard');

let suhuChart = null;
let currentPage = 1;

// ========== ANIMASI KARTU SUHU ==========
function updateCardAnimation(status) {
  const card = document.getElementById('suhuCard');
  if (!card) return;
  card.classList.remove('normal', 'rendah', 'tinggi');
  if (status === 'NORMAL') card.classList.add('normal');
  else if (status === 'RENDAH') card.classList.add('rendah');
  else if (status === 'TINGGI') card.classList.add('tinggi');
  
  const body = document.body;
  if (status === 'TINGGI') body.classList.add('warm-bg');
  else if (status === 'RENDAH') body.classList.add('cold-bg');
  else body.classList.remove('warm-bg', 'cold-bg');
}

// ========== AKSEN DINAMIS BERDASARKAN SUHU ==========
function updateDynamicAccent(status) {
  let accentColor = '#f39c12'; // default
  if (status === 'RENDAH') accentColor = '#3498db';
  else if (status === 'TINGGI') accentColor = '#e74c3c';
  else accentColor = '#2ecc71';
  
  // Ubah border-left h2 di semua halaman (jika ada)
  const headings = document.querySelectorAll('h2');
  headings.forEach(h => {
    h.style.borderLeftColor = accentColor;
  });
  
  // Ubah warna tombol simulasi (jika ada)
  const simBtn = document.getElementById('toggleSimulationBtn');
  if (simBtn) simBtn.style.backgroundColor = accentColor;
}

// ========== AMBANG BATAS ==========
async function loadThresholds() {
  const data = await apiCall('/api/thresholds');
  document.getElementById('minThreshold').innerText = data.suhu_min;
  document.getElementById('maxThreshold').innerText = data.suhu_max;
  return data;
}

// ========== UPDATE DATA TERBARU ==========
async function updateLatest() {
  const data = await apiCall('/api/sensors/latest');
  const suhu = data.latest.suhu;
  const status = data.latest.status;
  const timestamp = data.latest.timestamp;
  
  document.getElementById('suhuValue').innerHTML = `${suhu.toFixed(1)} <span style="font-size:1.5rem;">°C</span>`;
  
  const badge = document.getElementById('suhuStatusBadge');
  badge.innerText = status;
  badge.className = `suhu-status status-${status.toLowerCase()}`;
  
  // Update termometer fill
  const th = await loadThresholds();
  const min = th.suhu_min, max = th.suhu_max;
  let percent = ((suhu - min) / (max - min)) * 100;
  percent = Math.min(100, Math.max(0, percent));
  document.getElementById('thermometerFill').style.width = `${percent}%`;
  
  updateCardAnimation(status);
  updateDynamicAccent(status);
  
  // Indikator mode
  if (data.simulationMode === true) {
    document.getElementById('simulationIndicator').innerHTML = '<span class="simulation-badge">⚠️ Mode Simulasi (ESP offline / manual ON)</span>';
    document.getElementById('espStatus').innerHTML = '<span style="color:#f39c12;">Simulasi aktif</span>';
  } else {
    document.getElementById('simulationIndicator').innerHTML = '<span style="color:#2ecc71;">✅ ESP32 Online</span>';
    document.getElementById('espStatus').innerHTML = '<span style="color:#2ecc71;">Terhubung</span>';
  }
  
  if (timestamp) {
    const date = new Date(timestamp);
    document.getElementById('lastUpdate').innerText = date.toLocaleTimeString();
  }
}

// ========== GRAFIK ==========
async function loadChart() {
  const data = await apiCall('/api/sensors/chart');
  const labels = data.map(d => new Date(d.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'}));
  const values = data.map(d => d.suhu);
  if (suhuChart) suhuChart.destroy();
  const ctx = document.getElementById('suhuChart').getContext('2d');
  suhuChart = new Chart(ctx, {
    type: 'line',
    data: { 
      labels, 
      datasets: [{ 
        label: 'Suhu (°C)', 
        data: values, 
        borderColor: '#f39c12', 
        backgroundColor: 'rgba(243,156,18,0.1)',
        borderWidth: 3,
        pointRadius: 4,
        pointBackgroundColor: '#fff',
        pointBorderColor: '#f39c12',
        tension: 0.2,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { labels: { color: '#fff' } }
      },
      scales: {
        y: { grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#fff' } },
        x: { ticks: { color: '#fff', rotation: 45, maxRotation: 45 } }
      }
    }
  });
}

// ========== HISTORY ==========
async function loadHistory(page = 1) {
  currentPage = page;
  const res = await fetch(`/api/sensors/history?page=${page}&limit=10`);
  const data = await res.json();
  const tbody = document.querySelector('#historyTable tbody');
  tbody.innerHTML = '';
  data.data.forEach((row, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${(page-1)*10 + idx+1}</td>
      <td>${row.suhu.toFixed(1)} °C</td>
      <td><span class="status-${row.status.toLowerCase()}" style="padding:4px 12px; border-radius:20px;">${row.status}</span></td>
      <td>${new Date(row.timestamp).toLocaleString()}</td>
    `;
    tbody.appendChild(tr);
  });
  const paginationDiv = document.getElementById('pagination');
  paginationDiv.innerHTML = '';
  for (let i = 1; i <= data.totalPages; i++) {
    const btn = document.createElement('button');
    btn.innerText = i;
    btn.style.margin = '4px';
    if (i === page) btn.classList.add('active');
    btn.onclick = () => loadHistory(i);
    paginationDiv.appendChild(btn);
  }
}

// ========== EKSPOR EXCEL ==========
async function exportToExcel() {
  const res = await fetch('/api/sensors/history?page=1&limit=9999');
  const data = await res.json();
  const wsData = [['No', 'Suhu (°C)', 'Status', 'Waktu']];
  data.data.forEach((row, i) => {
    wsData.push([i+1, row.suhu, row.status, new Date(row.timestamp).toLocaleString()]);
  });
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Suhu');
  XLSX.writeFile(wb, `riwayat_suhu_${new Date().toISOString().slice(0,19)}.xlsx`);
}

// ========== HAPUS RIWAYAT ==========
document.getElementById('clearHistoryBtn')?.addEventListener('click', async () => {
  if (role !== 'admin') return alert('Akses ditolak (hanya admin)');
  if (confirm('Yakin hapus semua riwayat?')) {
    await apiCall('/api/sensors/history', { method: 'DELETE' });
    loadHistory(1);
    loadChart();
  }
});
document.getElementById('exportExcelBtn')?.addEventListener('click', exportToExcel);

// ========== TOMBOL KONTROL SIMULASI ==========
async function loadSimulationStatus() {
  try {
    const res = await fetch('/api/simulation/status');
    const data = await res.json();
    updateSimulationButton(data.simulationEnabled);
  } catch(e) {
    console.error('Gagal load status simulasi:', e);
  }
}

function updateSimulationButton(isEnabled) {
  const btn = document.getElementById('toggleSimulationBtn');
  if (!btn) return;
  btn.textContent = isEnabled ? '🔴 Mode Simulasi: ON (data tidak disimpan)' : '🟢 Mode Simulasi: OFF';
  btn.style.background = isEnabled ? '#e74c3c' : '#2ecc71';
}

const simBtn = document.getElementById('toggleSimulationBtn');
if (simBtn) {
  simBtn.addEventListener('click', async () => {
    const res = await fetch('/api/simulation/status');
    const { simulationEnabled } = await res.json();
    const newState = !simulationEnabled;
    await fetch('/api/simulation/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: newState })
    });
    updateSimulationButton(newState);
    updateLatest();
  });
}

// ========== AUTO REFRESH ==========
setInterval(() => {
  updateLatest();
  loadChart();
  loadHistory(currentPage);
}, 5000);

// ========== INISIALISASI ==========
loadThresholds();
updateLatest();
loadChart();
loadHistory();
loadSimulationStatus();
