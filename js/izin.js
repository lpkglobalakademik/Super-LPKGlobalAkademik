// =========================================================
// MODUL IZIN KELUAR ASRAMA (js/izin.js)
// - Default tanggal: Hari ini
// - Rentang tanggal: Hari ini s.d. +7 hari (anti-backdate)
// - Jam operasional: 04:30 - 21:00 WIB (anti-backtime jika hari ini)
// - Auto-cancel pending > 24 jam (histori tetap tersimpan)
// - Sanitasi output (anti-XSS)
// =========================================================

const JAM_MIN = "04:30";
const JAM_MAX = "21:00";
const MAX_HARI_KEDEPAN = 7;

// Helper format tanggal lokal YYYY-MM-DD (mengikuti jam laptop/HP user, bukan UTC)
function getLocalDateStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Helper format jam lokal HH:MM
function getLocalTimeStr(dateObj = new Date()) {
  const hh = String(dateObj.getHours()).padStart(2, "0");
  const mm = String(dateObj.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// Helper untuk mencegah XSS saat merender teks dari user
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showIzinMsg(text, isError = false) {
  const el = document.getElementById("izin-msg");
  if (!el) return;
  el.textContent = text;
  el.className = `text-xs px-3 py-2 rounded-lg mb-3 ${
    isError
      ? "bg-red-900/40 border border-red-500/50 text-red-200"
      : "bg-emerald-900/40 border border-emerald-500/50 text-emerald-200"
  }`;
  el.classList.remove("hidden");
}

// Atur default tanggal = hari ini, min = hari ini, max = hari ini + 7 hari
// Helper tambah menit ke objek Date lalu kembalikan HH:MM
function getTimePlusMinutes(dateObj, minutesToAdd) {
  const d = new Date(dateObj.getTime() + minutesToAdd * 60000);
  return getLocalTimeStr(d);
}

// Atur default tanggal = hari ini & default jam = real-time (jam keluar = sekarang, kembali = +1 jam)
function setupIzinDateTimeLimits() {
  const elTgl = document.getElementById("izin-tgl");
  const elKeluar = document.getElementById("izin-jam-keluar");
  const elKembali = document.getElementById("izin-jam-kembali");
  if (!elTgl || !elKeluar || !elKembali) return;

  const now = new Date();
  const todayStr = getLocalDateStr(now);

  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + MAX_HARI_KEDEPAN);
  const maxDateStr = getLocalDateStr(maxDate);

  elTgl.min = todayStr;
  elTgl.max = maxDateStr;
  if (!elTgl.value || elTgl.value < todayStr || elTgl.value > maxDateStr) {
    elTgl.value = todayStr;
  }

  // Hitung jam default real-time yang tetap berada di rentang 04:30 - 21:00
  const applyTimeMinAndDefault = (forceDefault = false) => {
    const current = new Date();
    const nowTime = getLocalTimeStr(current);
    const minKeluar =
      elTgl.value === todayStr && nowTime > JAM_MIN ? nowTime : JAM_MIN;

    elKeluar.min = minKeluar;
    elKeluar.max = JAM_MAX;
    elKembali.min = minKeluar;
    elKembali.max = JAM_MAX;

    if (forceDefault || !elKeluar.value) {
      let defaultKeluar = nowTime;
      if (defaultKeluar < JAM_MIN) defaultKeluar = JAM_MIN;
      if (defaultKeluar > JAM_MAX) defaultKeluar = JAM_MAX;
      elKeluar.value = defaultKeluar;
    }

    if (forceDefault || !elKembali.value) {
      let defaultKembali = getTimePlusMinutes(current, 60);
      if (defaultKembali < elKeluar.value) defaultKembali = elKeluar.value;
      if (defaultKembali > JAM_MAX) defaultKembali = JAM_MAX;
      elKembali.value = defaultKembali;
    }
  };

  applyTimeMinAndDefault(true);
  elTgl.onchange = () => applyTimeMinAndDefault(false);
}

// Jalankan pembersihan izin basi (> 24 jam) + muat data
async function loadIzinData() {
  setupIzinDateTimeLimits();

  const tbody = document.getElementById("izin-table-body");
  if (!tbody || typeof db === "undefined") return;

  tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Memuat data izin...</td></tr>`;

  try {
    // 1. Auto-cancel izin pending > 24 jam di Supabase
    await db.rpc("auto_batal_izin_expired");

    // 2. Ambil data sesuai role (siswa hanya melihat miliknya)
    let query = db
      .from("izin_asrama")
      .select("*, siswa(nama_lengkap, nis)")
      .order("created_at", { ascending: false });

    if (window.currentUser && window.currentUser.role === "siswa") {
      query = query.eq("id_siswa", window.currentUser.id_siswa);
    }

    const { data, error } = await query;
    if (error) throw error;

    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada riwayat izin keluar asrama.</td></tr>`;
      return;
    }

    tbody.innerHTML = data
      .map((row) => {
        const nama = escapeHtml(row.siswa?.nama_lengkap || "-");
        const nis = escapeHtml(row.siswa?.nis || "");
        const tgl = escapeHtml(row.tanggal_keluar || "-");
        const jam = `${escapeHtml(String(row.jam_keluar).slice(0, 5))} - ${escapeHtml(String(row.jam_kembali).slice(0, 5))}`;
        const alasan = escapeHtml(row.alasan || "-");
        const catatan = row.catatan_sistem
          ? `<p class="text-[10px] text-amber-300/90 mt-1 italic">${escapeHtml(row.catatan_sistem)}</p>`
          : "";

        let badgeClass = "bg-amber-500/20 text-amber-300 border-amber-500/40";
        let statusLabel = "PENDING";
        if (row.status === "disetujui") {
          badgeClass = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
          statusLabel = "DISETUJUI";
        } else if (row.status === "ditolak") {
          badgeClass = "bg-red-500/20 text-red-300 border-red-500/40";
          statusLabel = "DITOLAK";
        } else if (row.status === "dibatalkan") {
          badgeClass = "bg-slate-600/30 text-slate-300 border-slate-500/40";
          statusLabel = "DIBATALKAN";
        }

        let aksi = `<span class="text-slate-500 text-[10px]">—</span>`;
        if (window.currentUser?.role === "siswa" && row.status === "pending") {
          aksi = `<button onclick="batalIzinManual('${row.id}')" class="px-2.5 py-1 rounded bg-red-900/40 border border-red-500/40 text-red-200 hover:bg-red-800/60 text-[10px] font-semibold">Batalkan</button>`;
        }

        return `
          <tr class="hover:bg-navy-800/40 transition">
            <td class="px-4 py-3 font-mono whitespace-nowrap">${tgl}</td>
            <td class="px-4 py-3">
              <div class="font-semibold text-white">${nama}</div>
              <div class="text-[10px] text-slate-400 font-mono">${nis}</div>
            </td>
            <td class="px-4 py-3 font-mono whitespace-nowrap">${jam}</td>
            <td class="px-4 py-3">
              <div>${alasan}</div>
              ${catatan}
            </td>
            <td class="px-4 py-3">
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${badgeClass}">${statusLabel}</span>
            </td>
            <td class="px-4 py-3 text-right">${aksi}</td>
          </tr>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Gagal memuat izin:", err);
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-red-400">Gagal memuat data izin.</td></tr>`;
  }
}

// Batalkan izin manual oleh siswa (tetap simpan histori)
async function batalIzinManual(idIzin) {
  if (!confirm("Yakin ingin membatalkan pengajuan izin ini?")) return;
  try {
    const { error } = await db
      .from("izin_asrama")
      .update({
        status: "dibatalkan",
        catatan_sistem: "Dibatalkan oleh siswa."
      })
      .eq("id", idIzin)
      .eq("status", "pending");

    if (error) throw error;
    showIzinMsg("Pengajuan izin berhasil dibatalkan.");
    loadIzinData();
  } catch (err) {
    showIzinMsg("Gagal membatalkan izin: " + err.message, true);
  }
}

// Handler submit form izin dengan validasi ketat
const formIzin = document.getElementById("form-izin-asrama");
if (formIzin) {
  setupIzinDateTimeLimits();

  formIzin.addEventListener("submit", async (e) => {
    e.preventDefault();

    const now = new Date();
    const todayStr = getLocalDateStr(now);
    const nowTimeStr = getLocalTimeStr(now);

    const maxDate = new Date(now);
    maxDate.setDate(maxDate.getDate() + MAX_HARI_KEDEPAN);
    const maxDateStr = getLocalDateStr(maxDate);

    const tgl = document.getElementById("izin-tgl").value;
    const jamKeluar = document.getElementById("izin-jam-keluar").value;
    const jamKembali = document.getElementById("izin-jam-kembali").value;
    const alasan = document.getElementById("izin-alasan").value.trim();

    // 1. Validasi tanggal: tidak boleh backdate & maksimal +7 hari
    if (tgl < todayStr) {
      return showIzinMsg("Tanggal keluar tidak boleh di masa lalu (backdate).", true);
    }
    if (tgl > maxDateStr) {
      return showIzinMsg(`Pengajuan izin maksimal hanya untuk ${MAX_HARI_KEDEPAN} hari ke depan.`, true);
    }

    // 2. Validasi jam operasional 04:30 - 21:00
    if (jamKeluar < JAM_MIN || jamKeluar > JAM_MAX || jamKembali < JAM_MIN || jamKembali > JAM_MAX) {
      return showIzinMsg("Izin keluar hanya diizinkan pada pukul 04:30 sampai 21:00 WIB.", true);
    }

    // 3. Validasi anti-backtime jika tanggal keluar adalah hari ini
    if (tgl === todayStr && jamKeluar < nowTimeStr) {
      return showIzinMsg(`Jam keluar tidak boleh lebih awal dari waktu sekarang (${nowTimeStr} WIB).`, true);
    }

    // 4. Validasi jam kembali harus lebih besar dari jam keluar
    if (jamKembali <= jamKeluar) {
      return showIzinMsg("Jam rencana kembali harus lebih akhir dari jam keluar.", true);
    }

    // 5. Validasi panjang alasan
    if (alasan.length < 5) {
      return showIzinMsg("Mohon tulis keperluan izin minimal 5 karakter.", true);
    }

    try {
      // 6. Cek apakah masih ada izin pending (cegah spam pengajuan)
      const { data: pendingList } = await db
        .from("izin_asrama")
        .select("id")
        .eq("id_siswa", window.currentUser.id_siswa)
        .eq("status", "pending");

      if (pendingList && pendingList.length > 0) {
        return showIzinMsg("Anda masih memiliki pengajuan izin yang berstatus PENDING. Tunggu diproses atau batalkan terlebih dahulu.", true);
      }

      const { error } = await db.from("izin_asrama").insert({
        id_siswa: window.currentUser.id_siswa,
        tanggal_keluar: tgl,
        jam_keluar: jamKeluar,
        jam_kembali: jamKembali,
        alasan: alasan,
        status: "pending"
      });

      if (error) throw error;

      formIzin.reset();
      setupIzinDateTimeLimits(); // kembalikan default tanggal ke hari ini
      showIzinMsg("Pengajuan izin berhasil dikirim. Menunggu persetujuan.");
      loadIzinData();
    } catch (err) {
      showIzinMsg("Gagal mengajukan izin: " + err.message, true);
    }
  });
}