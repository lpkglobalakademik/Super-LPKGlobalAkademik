// =========================================================
// MODUL IZIN KELUAR ASRAMA (js/izin.js)
// - Jam operasional: 04:30 - 21:00 WIB
// - Auto-cancel pending > 24 jam (histori tetap tersimpan)
// - Sanitasi output (anti-XSS)
// =========================================================

const JAM_MIN = "04:30";
const JAM_MAX = "21:00";

// Helper kecil untuk mencegah XSS saat merender teks dari user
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

// Jalankan pembersihan izin basi (> 24 jam) + muat data
async function loadIzinData() {
  const tbody = document.getElementById("izin-table-body");
  if (!tbody || typeof db === "undefined") return;

  tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Memuat data izin...</td></tr>`;

  try {
    // 1. Panggil fungsi auto-cancel di Supabase agar histori > 24 jam terupdate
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

        // Aksi: Siswa hanya bisa batalkan manual jika masih pending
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
  // Kunci min/max langsung di input HTML
  const elTgl = document.getElementById("izin-tgl");
  const elKeluar = document.getElementById("izin-jam-keluar");
  const elKembali = document.getElementById("izin-jam-kembali");
  const todayStr = new Date().toISOString().split("T")[0];
  if (elTgl) elTgl.min = todayStr;
  if (elKeluar) { elKeluar.min = JAM_MIN; elKeluar.max = JAM_MAX; }
  if (elKembali) { elKembali.min = JAM_MIN; elKembali.max = JAM_MAX; }

  formIzin.addEventListener("submit", async (e) => {
    e.preventDefault();

    const tgl = elTgl.value;
    const jamKeluar = elKeluar.value;
    const jamKembali = elKembali.value;
    const alasan = document.getElementById("izin-alasan").value.trim();

    // 1. Validasi tanggal tidak boleh di masa lalu
    if (tgl < todayStr) {
      return showIzinMsg("Tanggal keluar tidak boleh di masa lalu.", true);
    }

    // 2. Validasi jam operasional 04:30 - 21:00
    if (jamKeluar < JAM_MIN || jamKeluar > JAM_MAX || jamKembali < JAM_MIN || jamKembali > JAM_MAX) {
      return showIzinMsg("Izin keluar hanya diizinkan pada pukul 04:30 sampai 21:00 WIB.", true);
    }

    // 3. Validasi jam kembali harus lebih besar dari jam keluar
    if (jamKembali <= jamKeluar) {
      return showIzinMsg("Jam rencana kembali harus lebih akhir dari jam keluar.", true);
    }

    // 4. Validasi panjang alasan
    if (alasan.length < 5) {
      return showIzinMsg("Mohon tulis keperluan izin minimal 5 karakter.", true);
    }

    try {
      // 5. Cek apakah masih ada izin pending (cegah spam pengajuan)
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
      showIzinMsg("Pengajuan izin berhasil dikirim. Menunggu persetujuan.");
      loadIzinData();
    } catch (err) {
      showIzinMsg("Gagal mengajukan izin: " + err.message, true);
    }
  });
}