const { role } = checkAuth();
if (role !== 'admin') window.location.href = '/dashboard.html';
renderNavbar(role, 'calibration');

async function loadData() {
  const th = await apiCall('/api/thresholds');
  document.getElementById('minTemp').value = th.suhu_min;
  document.getElementById('maxTemp').value = th.suhu_max;
  const cal = await apiCall('/api/calibration');
  document.getElementById('offset').value = cal.offset;
}
document.getElementById('saveThreshold').onclick = async () => {
  const suhu_min = parseFloat(document.getElementById('minTemp').value);
  const suhu_max = parseFloat(document.getElementById('maxTemp').value);
  await apiCall('/api/thresholds', { method: 'POST', body: JSON.stringify({ suhu_min, suhu_max }) });
  alert('✅ Ambang batas berhasil disimpan');
};
document.getElementById('saveCalib').onclick = async () => {
  const offset = parseFloat(document.getElementById('offset').value);
  const esp_ip = document.getElementById('espIp').value;
  const res = await apiCall('/api/calibration', { method: 'POST', body: JSON.stringify({ offset, esp_ip }) });
  document.getElementById('calibMsg').innerHTML = res.sentToESP ? '✅ Offset dikirim ke ESP32' : '⚠️ Offset disimpan di server (ESP32 tidak merespon)';
};
loadData();
