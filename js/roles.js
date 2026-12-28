const ROLE_RULES = {
  kepala: {
    label: 'Kepala LPK',
    menus: [
      { id: 'overview', label: 'Overview Eksekutif' },
      { id: 'izin', label: 'Izin Keluar Asrama' },
      { id: 'raport', label: 'Raport & Grafik' },
      { id: 'password', label: 'Ubah Password' }
    ],
    canFilterKelas: true,      // Bisa pilih Semua / Kelas A / Kelas B
    lockKelasAmpu: false,      // Tidak dikunci ke 1 kelas
    canAjukanIzin: false,      // Hanya memantau & menyetujui
    canApproveIzin: true,      // Boleh Setujui / Tolak / Check-In
    canEditProfil: false,      // Bukan siswa
    canPrintRaport: true       // Boleh cetak raport semua siswa
  },

  admin: {
    label: 'Admin LPK',
    menus: [
      { id: 'overview', label: 'Data Master & Siswa' },
      { id: 'izin', label: 'Izin Keluar Asrama' },
      { id: 'raport', label: 'Raport & Grafik' },
      { id: 'password', label: 'Ubah Password' }
    ],
    canFilterKelas: true,
    lockKelasAmpu: false,
    canAjukanIzin: false,
    canApproveIzin: true,
    canEditProfil: false,
    canPrintRaport: true
  },

  guru: {
    label: 'Guru Pengajar',
    menus: [
      { id: 'overview', label: 'Overview Kelas' },
      { id: 'izin', label: 'Izin Keluar Asrama' },
      { id: 'raport', label: 'Raport & Grafik' },
      { id: 'password', label: 'Ubah Password' }
    ],
    canFilterKelas: true,
    lockKelasAmpu: true,       // Otomatis dikunci ke kelas_ampu (A atau B)
    canAjukanIzin: false,
    canApproveIzin: false,     // Ubah ke true jika Guru boleh approve izin
    canEditProfil: false,
    canPrintRaport: true
  },

  siswa: {
    label: 'Siswa',
    menus: [
      { id: 'overview', label: 'Performa & Grafik' },
      { id: 'izin', label: 'Izin Keluar Asrama' },
      { id: 'raport', label: 'Raport & Grafik' },
      { id: 'profil', label: 'Edit Profil & Foto' },
      { id: 'password', label: 'Ubah Password' }
    ],
    canFilterKelas: false,     // Tidak ada dropdown filter kelas
    lockKelasAmpu: false,
    canAjukanIzin: true,       // Boleh mengisi form pengajuan izin
    canApproveIzin: false,
    canEditProfil: true,
    canPrintRaport: true
  }
};

// Fungsi bantu untuk mengambil aturan role yang sedang login
function getRoleRule() {
  if (!currentUser) return ROLE_RULES.siswa;
  return ROLE_RULES[currentUser.role] || ROLE_RULES.siswa;
}