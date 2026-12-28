let raportChartInstance = null;

function populateRaportDropdown() {
  const select = document.getElementById('raport-select-siswa');
  if (!select) return;

  select.innerHTML = allSiswa
    .map(s => `<option value="${s.id_siswa}">${s.nis} — ${s.nama_lengkap} (Kls ${s.kelas || '-'})</option>`)
    .join('');

  select.disabled = currentUser.role === 'siswa';
  if (allSiswa.length > 0) {
    renderRaport(allSiswa[0].id_siswa);
  }
}

async function renderRaport(idSiswa) {
  const s = allSiswa.find(item => String(item.id_siswa) === String(idSiswa));
  if (!s) return;

  const tgl = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  document.getElementById('rpt-tanggal-cetak').textContent = `Bandung, ${tgl}`;
  document.getElementById('rpt-foto').src = s.foto_url || 'https://placehold.co/96x120/05162F/F5C451?text=FOTO';
  document.getElementById('rpt-nis').textContent = s.nis || '-';
  document.getElementById('rpt-kelas').textContent = `Kelas ${s.kelas || '-'}`;
  document.getElementById('rpt-nama').textContent = s.nama_lengkap || '-';
  document.getElementById('rpt-jk').textContent = s.jenis_kelamin || '-';
  document.getElementById('rpt-alamat').textContent = s.alamat || '-';

  // Ambil data pelanggaran dari Supabase
  const { data: pelData } = await db
    .from('pelanggaran')
    .select('tanggal, jenis_pelanggaran, keterangan')
    .eq('id_siswa', s.id_siswa)
    .order('tanggal', { ascending: false });

  const pelBody = document.getElementById('rpt-pelanggaran-body');
  if (pelData && pelData.length > 0) {
    pelBody.innerHTML = pelData.map(p => `
      <tr>
        <td class="px-3 py-1">${p.tanggal || '-'}</td>
        <td class="px-3 py-1">${p.jenis_pelanggaran || '-'}</td>
        <td class="px-3 py-1">${p.keterangan || '-'}</td>
      </tr>`).join('');
  } else {
    pelBody.innerHTML = `<tr><td colspan="3" class="px-3 py-2 text-center text-slate-400">Nihil — Disiplin Baik</td></tr>`;
  }

  // Grafik sementara Progres Kotoba -> Irodori 1 -> Irodori 2
  // (Nanti otomatis terhubung ke input timeline guru)
  const canvas = document.getElementById('raportChart');
  if (!canvas) return;
  if (raportChartInstance) raportChartInstance.destroy();
  raportChartInstance = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: ['Bab 1', 'Bab 2', 'Bab 3', 'Bab 4', 'Bab 5', 'Bab 6', 'Bab 7', 'Bab 8'],
      datasets: [
        { label: 'Progres Kotoba', data: [80, 75, 84, 88, 90, null, null, null], borderColor: '#2563EB', tension: 0.2, spanGaps: true, borderWidth: 2 },
        { label: 'Progres Kotoba Irodori 1', data: [null, null, null, null, 82, 85, 79, null], borderColor: '#16A34A', tension: 0.2, spanGaps: true, borderWidth: 2 },
        { label: 'Progres Kotoba Irodori 2', data: [null, null, null, null, null, null, 86, 91], borderColor: '#DB2777', tension: 0.2, spanGaps: true, borderWidth: 2 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { y: { min: 0, max: 100 } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } } }
    }
  });
}
