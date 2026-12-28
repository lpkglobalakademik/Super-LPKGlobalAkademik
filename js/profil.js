let selectedFotoFile = null;

async function loadPeminatanOptions() {
  const { data } = await db.from('peminatan_bidang').select('*').order('nama_bidang');
  const select = document.getElementById('edit-peminatan');
  if (!select) return;
  select.innerHTML = '<option value="">-- Pilih Peminatan --</option>' +
    (data || []).map(p => `<option value="${p.id_peminatan}">${p.nama_bidang}</option>`).join('');
}

function populateEditForm(s) {
  document.getElementById('edit-nis-display').textContent = `NIS: ${s.nis}`;
  document.getElementById('edit-foto-preview').src = s.foto_url || 'https://placehold.co/96x96/0A1E3B/F5C451?text=FOTO';
  document.getElementById('edit-nama').value = s.nama_lengkap || '';
  document.getElementById('edit-jk').value = s.jenis_kelamin || '';
  document.getElementById('edit-wa').value = s.no_wa || '';
  document.getElementById('edit-email').value = s.email || '';
  document.getElementById('edit-alamat').value = s.alamat || '';
  document.getElementById('edit-pendidikan').value = s.pendidikan_terakhir || '';
  document.getElementById('edit-peminatan').value = s.id_peminatan || '';
  document.getElementById('edit-ortu').value = s.nama_orang_tua || '';
  document.getElementById('edit-kontak-ortu').value = s.kontak_orang_tua || '';
}

function previewFoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    alert('Ukuran foto maksimal 2 MB!');
    e.target.value = '';
    return;
  }
  selectedFotoFile = file;
  document.getElementById('edit-foto-preview').src = URL.createObjectURL(file);
}

const formEditProfil = document.getElementById('form-edit-profil');
if (formEditProfil) {
  formEditProfil.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSiswaProfil) return;
    const msg = document.getElementById('profil-msg');
    msg.className = 'text-xs px-3 py-2 rounded-lg bg-sky-950 text-sky-300 border border-sky-500/40';
    msg.textContent = 'Menyimpan...';
    msg.classList.remove('hidden');

    let fotoUrl = currentSiswaProfil.foto_url;
    if (selectedFotoFile) {
      const ext = selectedFotoFile.name.split('.').pop();
      const filePath = `${currentSiswaProfil.nis}.${ext}`;
      const { error: upErr } = await db.storage.from('foto-siswa').upload(filePath, selectedFotoFile, { upsert: true });
      if (upErr) {
        msg.className = 'text-xs px-3 py-2 rounded-lg bg-red-950 text-red-300 border border-red-500/40';
        msg.textContent = 'Gagal upload foto: ' + upErr.message;
        return;
      }
      const { data: pubUrl } = db.storage.from('foto-siswa').getPublicUrl(filePath);
      fotoUrl = pubUrl.publicUrl + '?t=' + Date.now();
    }

    const payload = {
      nama_lengkap: document.getElementById('edit-nama').value.trim(),
      jenis_kelamin: document.getElementById('edit-jk').value || null,
      no_wa: document.getElementById('edit-wa').value.trim(),
      email: document.getElementById('edit-email').value.trim(),
      alamat: document.getElementById('edit-alamat').value.trim(),
      pendidikan_terakhir: document.getElementById('edit-pendidikan').value || null,
      id_peminatan: document.getElementById('edit-peminatan').value || null,
      nama_orang_tua: document.getElementById('edit-ortu').value.trim(),
      kontak_orang_tua: document.getElementById('edit-kontak-ortu').value.trim(),
      foto_url: fotoUrl
    };

    const { error } = await db.from('profil_siswa').update(payload).eq('id_siswa', currentSiswaProfil.id_siswa);
    if (error) {
      msg.className = 'text-xs px-3 py-2 rounded-lg bg-red-950 text-red-300 border border-red-500/40';
      msg.textContent = 'Gagal simpan: ' + error.message;
      return;
    }

    selectedFotoFile = null;
    msg.className = 'text-xs px-3 py-2 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-500/40';
    msg.textContent = 'Profil berhasil diperbarui!';
    await loadDashboardData();
  });
}