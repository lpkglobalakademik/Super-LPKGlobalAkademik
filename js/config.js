const SUPABASE_URL = 'https://hykkfwapbekbeikzvebg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yL9jpXyW-3Vkp6YErE1PYw_ziQwju0l';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State global yang dipakai bersama antar file
let currentUser = null;
let currentSiswaProfil = null;
let allSiswa = [];