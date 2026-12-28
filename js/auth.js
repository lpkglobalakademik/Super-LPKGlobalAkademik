document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const errBox = document.getElementById('login-error');
  errBox.classList.add('hidden');

  const { data, error } = await db
    .from('users')
    .select('*')
    .eq('username', username)
    .eq('password_hash', password)
    .eq('status_aktif', true)
    .maybeSingle();

  if (error) {
    errBox.textContent = 'Gagal koneksi database: ' + error.message;
    errBox.classList.remove('hidden');
    return;
  }
  if (!data) {
    errBox.textContent = 'Username atau password salah.';
    errBox.classList.remove('hidden');
    return;
  }

  currentUser = data;
  enterDashboard(data);
});

async function enterDashboard(user) {
  const rule = getRoleRule();
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('dashboard-view').classList.remove('hidden');

  document.getElementById('sidebar-user-name').textContent = user.nama_lengkap;
  document.getElementById('sidebar-user-role').textContent =
    user.role === 'guru' ? `Guru Kelas ${user.kelas_ampu || '-'}` : rule.label;

  // Atur filter kelas sesuai js/roles.js
  const filterBar = document.getElementById('filter-bar');
  const filterKelas = document.getElementById('filter-kelas');

  if (!rule.canFilterKelas) {
    filterBar.classList.add('hidden');
  } else if (rule.lockKelasAmpu) {
    filterBar.classList.remove('hidden');
    filterKelas.innerHTML = `<option value="${user.kelas_ampu}">Kelas ${user.kelas_ampu}</option>`;
    filterKelas.value = user.kelas_ampu;
    filterKelas.disabled = true;
  } else {
    filterBar.classList.remove('hidden');
    filterKelas.innerHTML = `<option value="">Semua Kelas</option><option value="A">Kelas A</option><option value="B">Kelas B</option>`;
    filterKelas.disabled = false;
  }

  renderSidebar('overview');
  await loadPeminatanOptions();
  await loadDashboardData();
  switchPanel('overview');
}

function renderSidebar(activeId) {
  const rule = getRoleRule();
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = rule.menus.map((item) => `
    <button onclick="switchPanel('${item.id}')"
      class="w-full text-left px-3 py-2.5 rounded-lg font-medium transition flex items-center gap-2.5 ${item.id === activeId ? 'bg-gold-500/15 text-gold-400 border border-gold-500/30' : 'text-slate-300 hover:bg-navy-800 hover:text-white'}">
      <span class="w-1.5 h-1.5 rounded-full ${item.id === activeId ? 'bg-gold-400' : 'bg-navy-700'}"></span>
      ${item.label}
    </button>`).join('');
}

function switchPanel(panelId) {
  const rule = getRoleRule();
  const panels = ['overview', 'profil', 'izin', 'password', 'raport'];
  panels.forEach(p => {
    const el = document.getElementById('panel-' + p);
    if (el) el.classList.toggle('hidden', p !== panelId);
  });

  const titles = {
    overview: 'Overview • Squad & Analytics',
    profil: 'Edit Profil & Biodata Siswa',
    izin: 'Izin Keluar Asrama',
    password: 'Ubah Password Akun',
    raport: 'Raport Perkembangan Siswa'
  };
  document.getElementById('page-title').textContent = titles[panelId] || 'Overview';
  renderSidebar(panelId);

  if (panelId === 'profil' && currentSiswaProfil) populateEditForm(currentSiswaProfil);
  if (panelId === 'izin') {
    document.getElementById('izin-form-card').classList.toggle('hidden', !rule.canAjukanIzin);
    loadIzinData();
  }
  if (panelId === 'password') {
    document.getElementById('pwd-msg').classList.add('hidden');
    document.getElementById('form-ubah-password').reset();
  }
  if (panelId === 'raport') populateRaportDropdown();
}

document.getElementById('form-ubah-password').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const pwdLama = document.getElementById('pwd-lama').value.trim();
  const pwdBaru = document.getElementById('pwd-baru').value.trim();
  const pwdKonf = document.getElementById('pwd-konfirmasi').value.trim();
  const msg = document.getElementById('pwd-msg');

  const showMsg = (text, ok) => {
    msg.className = ok
      ? 'text-xs px-3 py-2 rounded-lg mb-3 bg-emerald-950 text-emerald-300 border border-emerald-500/40'
      : 'text-xs px-3 py-2 rounded-lg mb-3 bg-red-950 text-red-300 border border-red-500/40';
    msg.textContent = text;
    msg.classList.remove('hidden');
  };

  if (pwdLama !== currentUser.password_hash) return showMsg('Password lama tidak sesuai.', false);
  if (pwdBaru !== pwdKonf) return showMsg('Konfirmasi password baru tidak sama.', false);

  const { error } = await db.from('users').update({ password_hash: pwdBaru }).eq('id_user', currentUser.id_user);
  if (error) return showMsg('Gagal mengubah password: ' + error.message, false);

  currentUser.password_hash = pwdBaru;
  document.getElementById('form-ubah-password').reset();
  showMsg('Password berhasil diubah!', true);
});

function logout() {
  currentUser = null;
  currentSiswaProfil = null;
  document.getElementById('dashboard-view').classList.add('hidden');
  document.getElementById('login-view').classList.remove('hidden');
  document.getElementById('login-form').reset();
}