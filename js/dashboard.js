let radarChartInstance = null;
let lineChartInstance = null;

const TAG_BADGE = {
  berprestasi: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40',
  aman: 'bg-sky-500/15 text-sky-300 border border-sky-500/40',
  perhatian: 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
};

async function loadDashboardData() {
  const { count: bukuCount } = await db.from('master_buku').select('*', { count: 'exact', head: true });
  document.getElementById('kpi-buku').textContent = bukuCount || 0;

  let query = db.from('profil_siswa').select('*').order('nis', { ascending: true });
  if (currentUser.role === 'guru' && currentUser.kelas_ampu) {
    query = query.eq('kelas', currentUser.kelas_ampu);
  } else if (currentUser.role === 'siswa') {
    query = query.eq('id_user', currentUser.id_user);
  }

  const { data: siswa, error } = await query;
  if (error) {
    document.getElementById('siswa-table-body').innerHTML =
      `<tr><td colspan="6" class="p-4 text-center text-red-400">Error: ${error.message}</td></tr>`;
    return;
  }

  allSiswa = siswa || [];
  if (currentUser.role === 'siswa' && allSiswa.length > 0) {
    currentSiswaProfil = allSiswa[0];
  }

  updateKPI(allSiswa);
  renderTable(allSiswa);
  if (allSiswa.length > 0) {
    await selectSiswa(allSiswa[0]);
  } else {
    initRadarChart([0, 0, 0, 0, 0]);
    initLineChart([], [], [], []);
  }
}

function updateKPI(list) {
  document.getElementById('kpi-total').textContent = list.length;
  document.getElementById('kpi-berprestasi').textContent = list.filter(s => s.tag_otomatis === 'berprestasi').length;
  document.getElementById('kpi-perhatian').textContent = list.filter(s => s.tag_otomatis === 'perhatian').length;
  document.getElementById('kpi-kelas-label').textContent =
    currentUser.role === 'guru' ? `Kls ${currentUser.kelas_ampu}` : (currentUser.role === 'siswa' ? 'Pribadi' : 'All');
}

function applyFilters() {
  const kls = document.getElementById('filter-kelas').value;
  const tag = document.getElementById('filter-tag').value;
  const filtered = allSiswa.filter(s => (!kls || s.kelas === kls) && (!tag || s.tag_otomatis === tag));
  updateKPI(filtered);
  renderTable(filtered);
}

function renderTable(list) {
  document.getElementById('table-count').textContent = `${list.length} siswa ditampilkan`;
  const tbody = document.getElementById('siswa-table-body');
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Tidak ada siswa yang sesuai filter.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map((s) => `
    <tr onclick='selectSiswa(${JSON.stringify(s).replace(/'/g, "&apos;")})' class="fm-card-hover cursor-pointer transition">
      <td class="px-4 py-3 font-mono text-[11px] text-gold-400">${s.nis}</td>
      <td class="px-4 py-3 font-semibold text-white">${s.nama_lengkap}</td>
      <td class="px-4 py-3 text-slate-300">Kelas ${s.kelas || '-'}</td>
      <td class="px-4 py-3 text-slate-300">${s.batch || '-'}</td>
      <td class="px-4 py-3 capitalize text-slate-300">${s.status_siswa}</td>
      <td class="px-4 py-3 text-right">
        <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${TAG_BADGE[s.tag_otomatis] || 'bg-navy-800 text-slate-300'}">
          ${s.tag_otomatis}
        </span>
      </td>
    </tr>`).join('');
}

async function selectSiswa(s) {
  document.getElementById('detail-badge').textContent = `Kelas ${s.kelas || '-'} • ${s.batch || ''}`;
  document.getElementById('detail-nama').textContent = s.nama_lengkap;
  document.getElementById('detail-meta').textContent = `NIS: ${s.nis}`;
  document.getElementById('detail-kelas').textContent = s.kelas || '-';
  document.getElementById('detail-foto').src = s.foto_url || 'https://placehold.co/64x64/0A1E3B/F5C451?text=FOTO';

  const { data: nilaiData } = await db
    .from('penilaian')
    .select('tanggal, jenis, skor_angka, nilai_remedial')
    .eq('id_siswa', s.id_siswa)
    .order('tanggal', { ascending: true });

  const { data: pelData } = await db
    .from('pelanggaran')
    .select('tanggal, poin')
    .eq('id_siswa', s.id_siswa)
    .order('tanggal', { ascending: true });

  const totalPoin = (pelData || []).reduce((acc, p) => acc + (p.poin || 0), 0);
  document.getElementById('detail-poin').textContent = totalPoin;
  document.getElementById('detail-poin').className =
    totalPoin >= 30 ? 'text-sm font-bold text-red-400' : 'text-sm font-bold text-emerald-400';

  let radarValues = [80, 78, 82, 85, 88];
  if (nilaiData && nilaiData.length > 0) {
    const harian = nilaiData.filter(n => n.jenis === 'harian_bab').map(n => Math.max(Number(n.skor_angka), Number(n.nilai_remedial || 0)));
    const ujian = nilaiData.filter(n => n.jenis === 'ujian').map(n => Math.max(Number(n.skor_angka), Number(n.nilai_remedial || 0)));
    const avgHarian = harian.length ? harian.reduce((a, b) => a + b, 0) / harian.length : 0;
    const avgUjian = ujian.length ? ujian.reduce((a, b) => a + b, 0) / ujian.length : avgHarian;
    const att = Math.max(0, 100 - totalPoin);
    radarValues = [avgHarian, avgHarian, avgUjian, att, 95];
  }

  const avgRating = (radarValues.reduce((a, b) => a + b, 0) / radarValues.length).toFixed(1);
  document.getElementById('detail-rating').textContent = avgRating;
  initRadarChart(radarValues);

  if ((nilaiData && nilaiData.length > 0) || (pelData && pelData.length > 0)) {
    const labels = [...new Set([...(nilaiData || []).map(n => n.tanggal), ...(pelData || []).map(p => p.tanggal)])].sort();
    const seriHarian = labels.map(tgl => {
      const found = (nilaiData || []).find(n => n.tanggal === tgl && n.jenis === 'harian_bab');
      return found ? Math.max(Number(found.skor_angka), Number(found.nilai_remedial || 0)) : null;
    });
    const seriUjian = labels.map(tgl => {
      const found = (nilaiData || []).find(n => n.tanggal === tgl && n.jenis === 'ujian');
      return found ? Math.max(Number(found.skor_angka), Number(found.nilai_remedial || 0)) : null;
    });
    const seriPoin = labels.map(tgl =>
      (pelData || []).filter(p => p.tanggal === tgl).reduce((a, b) => a + b.poin, 0)
    );
    document.getElementById('line-subtitle').textContent = `Data live milik ${s.nama_lengkap} (${s.nis}).`;
    initLineChart(labels, seriHarian, seriUjian, seriPoin);
  } else {
    document.getElementById('line-subtitle').textContent = `Belum ada input nilai harian untuk ${s.nama_lengkap} (menampilkan contoh tren).`;
    initLineChart(
      ['Hari 1', 'Hari 2', 'Hari 3', 'Hari 4', 'Hari 5'],
      [72, 76, 80, 78, 85],
      [null, null, 75, null, 84],
      [0, 5, 0, 0, 0]
    );
  }
}

function initRadarChart(values) {
  const ctx = document.getElementById('radarChart').getContext('2d');
  if (radarChartInstance) radarChartInstance.destroy();
  radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: ['Bahasa', 'Skill Teknis', 'Ujian', 'Attitude', 'Kehadiran'],
      datasets: [{
        data: values,
        backgroundColor: 'rgba(217, 160, 38, 0.25)',
        borderColor: '#F5C451',
        borderWidth: 2,
        pointBackgroundColor: '#F5C451',
        pointBorderColor: '#040D1D'
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        r: {
          min: 0, max: 100,
          ticks: { display: false, stepSize: 25 },
          grid: { color: 'rgba(255,255,255,0.08)' },
          angleLines: { color: 'rgba(255,255,255,0.08)' },
          pointLabels: { color: '#CBD5E1', font: { size: 10, weight: 'bold' } }
        }
      }
    }
  });
}

function initLineChart(labels, harian, ujian, poin) {
  const ctx = document.getElementById('lineChart').getContext('2d');
  if (lineChartInstance) lineChartInstance.destroy();
  lineChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Nilai Harian (Bab)', data: harian, borderColor: '#F5C451', backgroundColor: 'rgba(245,196,81,0.15)', tension: 0.35, spanGaps: true, borderWidth: 2.5 },
        { label: 'Nilai Ujian Akhir', data: ujian, borderColor: '#34D399', backgroundColor: 'rgba(52,211,153,0.15)', tension: 0.25, spanGaps: true, borderWidth: 2.5, pointRadius: 5 },
        { label: 'Poin Pelanggaran', data: poin, borderColor: '#F87171', backgroundColor: 'rgba(248,113,113,0.15)', tension: 0.25, borderWidth: 2, borderDash: [4, 4] }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#CBD5E1', font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { min: 0, max: 100, ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.06)' } }
      }
    }
  });
}