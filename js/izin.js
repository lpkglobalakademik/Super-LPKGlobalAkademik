async function loadIzinData() {
  const tbody = document.getElementById('izin-table-body');
  if (!tbody) return;
  const rule = getRoleRule();

  let query = db
    .from('izin_asrama')
    .select('*, profil_siswa(nis, nama_lengkap, kelas)')
    .order('id_izin', { ascending: false });

  if (currentUser.role === 'siswa' && currentSiswaProfil) {
    query = query.eq('id_siswa', currentSiswaProfil.id_siswa);
  }

  const { data, error } = await query;
  if (error) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-red-400">Error: ${error.message}</td></tr>`;
    return;
  }

  const rows = (data || []).filter(row => {
    if (rule.lockKelasAmpu && currentUser.kelas_ampu) {
      return row.profil_siswa && row.profil_siswa.kelas === currentUser.kelas_ampu;
    }
    return true;
  });

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada pengajuan izin asrama.</td></tr>`;
    return;
  }

  const statusBadge = {
    pending: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    disetujui: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40',
    ditolak: 'bg-red-500/15 text-red-300 border border-red-500/40',
    selesai: 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
  };

  tbody.innerHTML = rows.map(r => {
    const nama = r.profil_siswa ? `${r.profil_siswa.nama_lengkap} (${r.profil_siswa.kelas})` : '-';
    const st = (r.status_izin || 'pending').toLowerCase();
    let aksi = '<span class="text-slate-500">-</span>';

    if (rule.canApproveIzin) {
      if (st === 'pending') {
        aksi = `
          <button onclick="updateStatusIzin('${r.id_izin}', 'disetujui')" class="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold mr-1">Setujui</button>
          <button onclick="updateStatusIzin('${r.id_izin}', 'ditolak')" class="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold">Tolak</button>
        `;
      } else if (st === 'disetujui') {
        aksi = `<button onclick="updateStatusIzin('${r.id_izin}', 'selesai')" class="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold">Check-In</button>`;
      }
    }

    return `
      <tr class="fm-card-hover">
        <td class="px-4 py-3 text-slate-300">${r.tanggal_izin || '-'}</td>
        <td class="px-4 py-3 font-semibold text-white">${nama}</td>
        <td class="px-4 py-3 text-slate-300">${r.jam_keluar || '-'} - ${r.rencana_kembali || '-'}</td>
        <td class="px-4 py-3 text-slate-300">${r.keperluan || '-'}</td>
        <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusBadge[st] || 'bg-navy-800 text-slate-300'}">${st}</span></td>
        <td class="px-4 py-3 text-right">${aksi}</td>
      </tr>`;
  }).join('');
}

async function updateStatusIzin(idIzin, statusBaru) {
  const { error } = await db.from('izin_asrama').update({ status_izin: statusBaru }).eq('id_izin', idIzin);
  if (error) { alert('Gagal update status: ' + error.message); return; }
  await loadIzinData();
}

const formIzin = document.getElementById('form-izin-asrama');
if (formIzin) {
  formIzin.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSiswaProfil) return;
    const msg = document.getElementById('izin-msg');
    const payload = {
      id_siswa: currentSiswaProfil.id_siswa,
      tanggal_izin: document.getElementById('izin-tgl').value,
      jam_keluar: document.getElementById('izin-jam-keluar').value,
      rencana_kembali: document.getElementById('izin-jam-kembali').value,
      keperluan: document.getElementById('izin-alasan').value.trim(),
      status_izin: 'pending'
    };
    const { error } = await db.from('izin_asrama').insert([payload]);
    if (error) {
      msg.className = 'text-xs px-3 py-2 rounded-lg mb-3 bg-red-950 text-red-300 border border-red-500/40';
      msg.textContent = 'Gagal mengajukan izin: ' + error.message;
      msg.classList.remove('hidden');
      return;
    }
    msg.className = 'text-xs px-3 py-2 rounded-lg mb-3 bg-emerald-950 text-emerald-300 border border-emerald-500/40';
    msg.textContent = 'Pengajuan izin berhasil dikirim!';
    msg.classList.remove('hidden');
    formIzin.reset();
    await loadIzinData();
  });
}