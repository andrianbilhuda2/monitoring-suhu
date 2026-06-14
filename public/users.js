const { role } = checkAuth();
if (role !== 'admin') window.location.href = '/dashboard.html';
renderNavbar(role, 'users');

async function loadUsers() {
  const users = await apiCall('/api/users');
  const tbody = document.querySelector('#userTable tbody');
  tbody.innerHTML = '';
  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${u.username}</strong></td>
      <td><span class="role-badge ${u.role === 'admin' ? 'admin' : ''}">${u.role}</span></td>
      <td>${new Date(u.created_at).toLocaleDateString()}</td>
      <td class="action-buttons">
        <button onclick="editUser(${u.id}, '${u.username}', '${u.role}')">✏️ Edit</button>
        ${u.role !== 'admin' ? `<button class="danger" onclick="deleteUser(${u.id})">🗑️ Hapus</button>` : ''}
      </td>
    `;
    tbody.appendChild(tr);
  });
}
window.editUser = async (id, oldName, oldRole) => {
  const newName = prompt('Username baru', oldName);
  if(!newName) return;
  const newRole = prompt('Role (admin/viewer)', oldRole);
  if(!newRole) return;
  const newPass = prompt('Password baru (kosongkan jika tidak ganti)');
  const body = { username: newName, role: newRole };
  if (newPass && newPass.length >= 4) body.password = newPass;
  await fetch(`/api/users/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  loadUsers();
};
window.deleteUser = async (id) => {
  if(confirm('Yakin menghapus user ini?')) {
    await apiCall(`/api/users/${id}`, { method: 'DELETE' });
    loadUsers();
  }
};
document.getElementById('addUserBtn').onclick = async () => {
  const username = document.getElementById('newUser').value;
  const password = document.getElementById('newPass').value;
  const role = document.getElementById('newRole').value;
  if (!username || !password || password.length < 4) return alert('Username dan password minimal 4 karakter');
  await apiCall('/api/users', { method: 'POST', body: JSON.stringify({ username, password, role }) });
  loadUsers();
  document.getElementById('newUser').value = '';
  document.getElementById('newPass').value = '';
};
loadUsers();
