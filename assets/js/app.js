/**
 * Buku Induk Siswa SD Global Mandiri Patrol — Frontend Controller v2.7
 * Peningkatan Lengkap v2.7:
 * 1. Template CSV Siswa Lengkap (termasuk kolom tambahan v2.6)
 * 2. Laporan Detail Baris Dilewati / Gagal saat Impor Siswa & Impor Nilai CSV
 * 3. Filter Status pada Buku Klaper & Cetak Massal
 * 4. Cetak Rekap Leger Nilai 1 Kelas Landscape A4 (leger.html)
 * 5. Watermark / Tanda Arsip Digital di footer cetak (tanggal & role)
 * 6. Pagination tabel Dashboard (25 / 50 / 100 / Semua)
 * 7. Backup JSON 1-Klik langsung ke komputer operator
 * 8. Ubah PIN ADMIN / VIEWER langsung dari Dashboard
 */

const SESSION_KEY = "bi_gmp_session";
let idleTimer = null;
let allStudents = [];
let filteredStudents = [];
let currentPage = 1;
let pageSize = 25;
let parsedImportRows = [];
let parsedImportNilaiRows = [];
let currentNilaiState = {};
let activeNilaiSemester = "s1";

const EXTRA_KEYS = [
  "anak_ke", "jml_saudara", "kewarganegaraan", "bahasa_rumah", "status_anak",
  "gol_darah", "tinggi_badan", "berat_badan", "riwayat_penyakit",
  "pend_ayah", "pekerjaan_ayah", "penghasilan_ayah",
  "pend_ibu", "pekerjaan_ibu", "penghasilan_ibu",
  "nama_wali", "pekerjaan_wali", "alamat_wali",
  "tgl_masuk", "diterima_kelas", "tgl_keluar"
];

let schoolProfile = {
  nama_sekolah: "", yayasan: "", alamat_sekolah: "", npsn: "",
  kepala_sekolah: "", nip_kepsek: "", kota_surat: "Patrol",
  logo_yayasan_url: "", logo_sekolah_url: "", mapel_list: ""
};

const DEFAULT_MAPEL_LIST = [
  { key: "pabp", label: "Pendidikan Agama & Budi Pekerti" },
  { key: "pp", label: "Pendidikan Pancasila" },
  { key: "bind", label: "Bahasa Indonesia" },
  { key: "mtk", label: "Matematika" },
  { key: "ipas", label: "IPAS (Ilmu Pengetahuan Alam & Sosial)" },
  { key: "bing", label: "Bahasa Inggris" },
  { key: "pjok", label: "PJOK" },
  { key: "seni", label: "Seni dan Budaya" }
];

let MAPEL_LIST = DEFAULT_MAPEL_LIST.map(m => ({ ...m }));

function applyMapelFromProfile() {
  if (!schoolProfile.mapel_list) return;
  try {
    const parsed = JSON.parse(schoolProfile.mapel_list);
    if (Array.isArray(parsed) && parsed.length > 0) MAPEL_LIST = parsed;
  } catch (e) {}
}

function showToast(msg, type = "info") {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white " +
    (type === "error" ? "bg-rose-600" : type === "success" ? "bg-emerald-600" : "bg-slate-800");
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 4500);
}

function getSession() {
  try { const raw = sessionStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; }
  catch (e) { return null; }
}
function setSession(data) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(data)); resetIdleTimer(); }
function logoutSession() {
  sessionStorage.removeItem(SESSION_KEY);
  clearTimeout(idleTimer);
  showToast("Layar dikunci. Sesi telah diakhiri.", "info");
  setTimeout(() => { window.location.href = "index.html"; }, 400);
}
function resetIdleTimer() {
  clearTimeout(idleTimer);
  if (!getSession()) return;
  idleTimer = setTimeout(() => {
    alert("Sesi otomatis dikunci karena tidak ada aktivitas selama " + window.APP_CONFIG.idleTimeoutMinutes + " menit.");
    logoutSession();
  }, window.APP_CONFIG.idleTimeoutMinutes * 60 * 1000);
}
["click", "keypress", "mousemove", "scroll"].forEach(ev => {
  document.addEventListener(ev, () => { if (getSession()) resetIdleTimer(); }, { passive: true });
});

function maskNumber(val, visibleStart = 6) {
  if (!val) return "-";
  const s = String(val);
  return s.length <= visibleStart ? s : s.slice(0, visibleStart) + "*".repeat(s.length - visibleStart);
}

function formatDrivePhotoUrl(url) {
  if (!url) return "";
  const s = String(url).trim();
  const m1 = s.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return "https://drive.google.com/thumbnail?id=" + m1[1] + "&sz=w400";
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return "https://drive.google.com/thumbnail?id=" + m2[1] + "&sz=w400";
  return s;
}

function formatTanggalIndo(dateObj) {
  const bulan = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  return `${dateObj.getDate()} ${bulan[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
}

function getPrintWatermarkText() {
  const s = getSession();
  const role = s ? s.role : "-";
  const now = new Date();
  const tgl = formatTanggalIndo(now) + " " + String(now.getHours()).padStart(2,"0") + ":" + String(now.getMinutes()).padStart(2,"0");
  return `Dicetak: ${tgl} WIB oleh ${role}`;
}

function getEffectiveSchoolConfig() {
  const cfg = window.APP_CONFIG;
  return {
    schoolName: schoolProfile.nama_sekolah || cfg.schoolName,
    foundation: schoolProfile.yayasan || cfg.foundation,
    address: schoolProfile.alamat_sekolah || cfg.address,
    npsn: schoolProfile.npsn || cfg.npsn,
    kepalaSekolah: schoolProfile.kepala_sekolah || "( ___________________________ )",
    nipKepsek: schoolProfile.nip_kepsek ? "NIP/NIY. " + schoolProfile.nip_kepsek : "NIP/NIY. ____________________",
    kotaSurat: schoolProfile.kota_surat || "Patrol",
    logoYayasan: formatDrivePhotoUrl(schoolProfile.logo_yayasan_url),
    logoSekolah: formatDrivePhotoUrl(schoolProfile.logo_sekolah_url)
  };
}

function jsonpRequest(params) {
  return new Promise((resolve, reject) => {
    const cbName = "cb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const script = document.createElement("script");
    const url = new URL(window.APP_CONFIG.apiUrl);
    Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
    url.searchParams.set("callback", cbName);
    const timer = setTimeout(() => { cleanup(); reject(new Error("Waktu koneksi ke server habis (timeout).")); }, 15000);
    function cleanup() { clearTimeout(timer); delete window[cbName]; if (script.parentNode) script.parentNode.removeChild(script); }
    window[cbName] = (res) => { cleanup(); resolve(res); };
    script.onerror = () => { cleanup(); reject(new Error("Gagal terhubung ke server Google Apps Script.")); };
    script.src = url.toString();
    document.body.appendChild(script);
  });
}

async function handleLogin(e) {
  e.preventDefault();
  const pinInput = document.getElementById("login-pin").value.trim();
  const btn = document.getElementById("btn-login");
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");
  if (!pinInput) { errEl.textContent = "Masukkan PIN akses terlebih dahulu."; errEl.classList.remove("hidden"); return; }
  btn.disabled = true; btn.textContent = "Memverifikasi...";
  try {
    const res = await jsonpRequest({ action: "auth", pin: pinInput });
    if (res && res.ok) {
      setSession({ token: res.token, role: res.role, pin: pinInput, loginAt: Date.now() });
      showToast("Login berhasil sebagai " + res.role, "success");
      initDashboard();
    } else { errEl.textContent = res.message || "PIN tidak valid."; errEl.classList.remove("hidden"); }
  } catch (err) { errEl.textContent = err.message; errEl.classList.remove("hidden"); }
  finally { btn.disabled = false; btn.textContent = "Masuk ke Sistem"; }
}

async function loadSchoolProfile() {
  const session = getSession();
  if (!session) return;
  try {
    const res = await jsonpRequest({ action: "get_settings", pin: session.pin });
    if (res && res.ok && res.data) {
      schoolProfile = Object.assign(schoolProfile, res.data);
      applyMapelFromProfile();
      const hdr = document.getElementById("hdr-school-name");
      if (hdr && schoolProfile.nama_sekolah) hdr.textContent = schoolProfile.nama_sekolah;
    }
  } catch (e) {}
}

async function loadAngkatanList() {
  const session = getSession();
  const sel = document.getElementById("filter-angkatan");
  if (!sel || !session) return;
  try {
    const res = await jsonpRequest({ action: "list_angkatan", pin: session.pin });
    if (res && res.ok && Array.isArray(res.data) && res.data.length) {
      const currentVal = sel.value;
      const opts = res.data.map(a => `<option value="${a}">Angkatan ${a}</option>`).join("");
      sel.innerHTML = opts + '<option value="ALL">Semua Angkatan (Arsip Alumni)</option>';
      if (currentVal && (res.data.includes(currentVal) || currentVal === "ALL")) sel.value = currentVal;
      else sel.value = res.data[0];
    }
  } catch (e) {}
}

async function initDashboard() {
  const session = getSession();
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const navActions = document.getElementById("nav-actions");
  const roleBadge = document.getElementById("role-badge");
  if (!loginView || !appView) return;

  if (!session) {
    loginView.classList.remove("hidden");
    appView.classList.add("hidden");
    if (navActions) navActions.style.display = "none";
    return;
  }

  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  if (navActions) navActions.style.display = "flex";
  if (roleBadge) roleBadge.textContent = "Akses: " + session.role;

  const isAdmin = session.role === "ADMIN";
  ["btn-add-student", "btn-import-csv", "btn-import-nilai", "btn-settings", "btn-mapel", "btn-backup", "btn-backup-json"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = isAdmin ? "inline-flex" : "none";
  });

  await Promise.all([loadSchoolProfile(), loadAngkatanList()]);
  await loadStudents();
}

async function loadStudents() {
  const session = getSession();
  const statusEl = document.getElementById("loading-status");
  const angkatanFilter = document.getElementById("filter-angkatan")?.value || "2026";
  if (statusEl) statusEl.classList.remove("hidden");
  try {
    const action = angkatanFilter === "ALL" ? "list_all" : "list";
    const res = await jsonpRequest({ action, pin: session.pin, angkatan: angkatanFilter });
    if (res && res.ok) { allStudents = res.data || []; currentPage = 1; filterStudents(); updateStats(allStudents); }
    else showToast(res.message || "Gagal memuat data.", "error");
  } catch (err) { showToast(err.message, "error"); }
  finally { if (statusEl) statusEl.classList.add("hidden"); }
}

function updateStats(list) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("stat-total", list.length);
  set("stat-aktif", list.filter(s => (s.status || "Aktif") === "Aktif").length);
  set("stat-l", list.filter(s => s.jk === "L").length);
  set("stat-p", list.filter(s => s.jk === "P").length);
}

function resetPageAndFilter() { currentPage = 1; filterStudents(); }

function filterStudents() {
  const q = (document.getElementById("search-input")?.value || "").toLowerCase();
  const st = document.getElementById("filter-status")?.value || "";
  filteredStudents = allStudents.filter(s => {
    const matchQ = !q || (s.nama || "").toLowerCase().includes(q) || String(s.nisn || "").includes(q) || String(s.nis || "").includes(q) || String(s.angkatan || "").includes(q);
    const matchSt = !st || (s.status || "Aktif") === st;
    return matchQ && matchSt;
  });
  renderStudentTable();
}

function changePage(delta) {
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  currentPage = Math.min(totalPages, Math.max(1, currentPage + delta));
  renderStudentTable();
}

function changePageSize() {
  pageSize = parseInt(document.getElementById("page-size-select")?.value || "25", 10);
  currentPage = 1;
  renderStudentTable();
}

function openKlaperPage() {
  const angkatan = document.getElementById("filter-angkatan")?.value || "2026";
  if (angkatan === "ALL") return showToast("Pilih satu angkatan tertentu untuk mencetak Buku Klaper.", "error");
  window.location.href = "klaper.html?angkatan=" + encodeURIComponent(angkatan);
}
function openLegerPage() {
  const angkatan = document.getElementById("filter-angkatan")?.value || "2026";
  if (angkatan === "ALL") return showToast("Pilih satu angkatan tertentu untuk mencetak Leger Nilai.", "error");
  window.location.href = "leger.html?angkatan=" + encodeURIComponent(angkatan);
}
function openBatchPrintPage() {
  const angkatan = document.getElementById("filter-angkatan")?.value || "2026";
  if (angkatan === "ALL") return showToast("Pilih satu angkatan tertentu untuk Cetak Massal.", "error");
  window.location.href = "batch.html?angkatan=" + encodeURIComponent(angkatan);
}

function renderStudentTable() {
  const tbody = document.getElementById("student-tbody");
  if (!tbody) return;
  const session = getSession();
  const isAdmin = session && session.role === "ADMIN";
  const isAll = document.getElementById("filter-angkatan")?.value === "ALL";

  const total = filteredStudents.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(total, start + pageSize);
  const pageList = filteredStudents.slice(start, end);

  const infoEl = document.getElementById("pagination-info");
  const indEl = document.getElementById("page-indicator");
  const prevBtn = document.getElementById("btn-prev-page");
  const nextBtn = document.getElementById("btn-next-page");
  if (infoEl) infoEl.textContent = total ? `Menampilkan ${start + 1}–${end} dari ${total} siswa` : "Menampilkan 0 data";
  if (indEl) indEl.textContent = `Hal ${currentPage} / ${totalPages}`;
  if (prevBtn) prevBtn.disabled = currentPage <= 1;
  if (nextBtn) nextBtn.disabled = currentPage >= totalPages;

  if (!pageList.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-8 text-center text-slate-500">Belum ada data siswa pada filter ini.</td></tr>';
    return;
  }
  tbody.innerHTML = pageList.map((s, idx) => {
    const ang = s.angkatan || "2026";
    return `
    <tr class="hover:bg-slate-50 border-b border-slate-100">
      <td class="px-4 py-3 text-sm text-slate-500">${isAll ? start + idx + 1 : (s.no_urut || start + idx + 1)}</td>
      <td class="px-4 py-3 text-sm font-medium text-slate-900">
        <div>${s.nama || "-"} ${isAll ? `<span class="ml-1 text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">${ang}</span>` : ""}</div>
        <div class="text-xs text-slate-500">NIK: ${maskNumber(s.nik, 6)}</div>
      </td>
      <td class="px-4 py-3 text-sm text-slate-600">${s.nis || "-"} / ${s.nisn || "-"}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${s.jk || "-"}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${s.tempat_lahir || "-"}, ${s.tanggal_lahir || "-"}</td>
      <td class="px-4 py-3 text-sm">
        <span class="px-2 py-0.5 rounded-full text-xs font-medium ${
          (s.status || "Aktif") === "Aktif" ? "bg-emerald-100 text-emerald-800" :
          s.status === "Lulus" ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800"
        }">${s.status || "Aktif"}</span>
      </td>
      <td class="px-4 py-3 text-right text-sm whitespace-nowrap space-x-1">
        ${isAdmin ? `
          <button onclick="openNilaiModal('${String(s.nisn).replace(/'/g, "")}', '${String(s.nama || "").replace(/'/g, "")}')" class="text-emerald-700 hover:text-emerald-900 font-medium text-xs bg-emerald-50 hover:bg-emerald-100 px-2 py-1.5 rounded-lg transition">Nilai</button>
          <button onclick="openEditModal('${String(s.nisn).replace(/'/g, "")}', '${ang}')" class="text-amber-700 hover:text-amber-900 font-medium text-xs bg-amber-50 hover:bg-amber-100 px-2 py-1.5 rounded-lg transition">Edit</button>
          <button onclick="openDeleteModal('${String(s.nisn).replace(/'/g, "")}', '${String(s.nama || "").replace(/'/g, "")}', '${ang}')" class="text-rose-700 hover:text-rose-900 font-medium text-xs bg-rose-50 hover:bg-rose-100 px-2 py-1.5 rounded-lg transition">Hapus</button>
        ` : ""}
        <a href="detail.html?nisn=${encodeURIComponent(s.nisn)}&angkatan=${encodeURIComponent(ang)}"
           class="text-indigo-700 hover:text-indigo-900 font-medium text-xs bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition">
          Buka / Cetak
        </a>
      </td>
    </tr>`;
  }).join("");
}

// === BACKUP JSON LOKAL 1-KLIK (v2.7) ===
async function downloadBackupJSON() {
  const session = getSession();
  showToast("Menyiapkan file backup JSON lengkap...", "info");
  try {
    const [resAll, resNilai] = await Promise.all([
      jsonpRequest({ action: "list_all", pin: session.pin }),
      jsonpRequest({ action: "list_nilai", pin: session.pin })
    ]);
    const payload = {
      app: "Buku Induk Siswa SD Global Mandiri Patrol",
      version: "v2.7",
      exported_at: new Date().toISOString(),
      school_profile: schoolProfile,
      mapel_list: MAPEL_LIST,
      students: (resAll && resAll.ok && resAll.data) || [],
      nilai_rapor: (resNilai && resNilai.ok && resNilai.data) || {}
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = `Backup_Buku_Induk_SD_GMP_${stamp}.json`;
    link.click();
    showToast("Backup JSON berhasil diunduh ke komputer Anda!", "success");
  } catch (err) { showToast("Gagal membuat backup JSON: " + err.message, "error"); }
}

// === UPLOAD PAS FOTO DRIVE ===
async function handlePhotoUpload(e, targetInputId, statusElId) {
  const file = e.target.files[0];
  const statusEl = document.getElementById(statusElId);
  const targetInput = document.getElementById(targetInputId);
  if (!file) return;
  if (!file.type.startsWith("image/")) return showToast("File harus berupa gambar (JPG/PNG).", "error");
  if (file.size > 2 * 1024 * 1024) return showToast("Ukuran foto maksimal 2 MB.", "error");
  if (statusEl) statusEl.textContent = "Mengunggah foto ke Google Drive...";
  const session = getSession();
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const base64Data = reader.result.split(",")[1];
      const res = await fetch(window.APP_CONFIG.apiUrl, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "upload_photo", pin: session.pin, filename: file.name, mimeType: file.type, base64: base64Data })
      });
      const data = await res.json();
      if (data.ok && data.url) {
        if (targetInput) targetInput.value = data.url;
        if (statusEl) statusEl.textContent = "Berhasil diunggah ke Google Drive!";
        showToast("Pas foto berhasil diunggah!", "success");
      } else { if (statusEl) statusEl.textContent = "Gagal: " + (data.message || "Error"); showToast(data.message || "Gagal mengunggah foto.", "error"); }
    } catch (err) { if (statusEl) statusEl.textContent = "Gagal koneksi: " + err.message; showToast("Error upload: " + err.message, "error"); }
  };
  reader.readAsDataURL(file);
}

// === PINDAH ANGKATAN ===
async function openMoveAngkatanPrompt() {
  const form = document.getElementById("form-edit-student");
  const fromAngkatan = form.angkatan.value.trim();
  const nisn = form.nisn_lama.value.trim();
  const nama = form.nama.value.trim();
  const toAngkatan = prompt(`Pindahkan siswa "${nama}" dari Angkatan ${fromAngkatan} ke Angkatan mana? (4 digit tahun, mis: 2025)`);
  if (!toAngkatan) return;
  const cleanTo = toAngkatan.replace(/[^0-9]/g, "");
  if (cleanTo.length !== 4) return showToast("Tahun angkatan tujuan harus 4 digit angka.", "error");
  if (cleanTo === fromAngkatan) return showToast("Angkatan tujuan sama dengan angkatan saat ini.", "error");
  const session = getSession();
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "move_angkatan", pin: session.pin, nisn, from_angkatan: fromAngkatan, to_angkatan: cleanTo })
    });
    const data = await res.json();
    if (data.ok) { showToast(data.message, "success"); closeEditModal(); await loadAngkatanList(); loadStudents(); }
    else showToast(data.message || "Gagal memindahkan siswa.", "error");
  } catch (err) { showToast("Error pindah angkatan: " + err.message, "error"); }
}

// === IMPOR NILAI MASSAL CSV (WITH DETAIL REPORT v2.7) ===
function openImportNilaiModal() {
  parsedImportNilaiRows = [];
  const fileEl = document.getElementById("csv-nilai-file-input"); if (fileEl) fileEl.value = "";
  const preview = document.getElementById("csv-nilai-preview"); if (preview) preview.textContent = "Pilih file CSV nilai untuk melihat pratinjau jumlah baris siswa.";
  const rep = document.getElementById("csv-nilai-report"); if (rep) { rep.classList.add("hidden"); rep.textContent = ""; }
  document.getElementById("btn-confirm-import-nilai").disabled = true;
  document.getElementById("modal-import-nilai").classList.remove("hidden");
}
function closeImportNilaiModal() { document.getElementById("modal-import-nilai").classList.add("hidden"); }

function downloadNilaiCSVTemplate() {
  const kelas = document.getElementById("import-nilai-kelas")?.value || "1";
  const sem = document.getElementById("import-nilai-semester")?.value || "s1";
  const mapelKeys = MAPEL_LIST.map(m => m.key);
  const headers = ["nisn", "nama", ...mapelKeys, "sakit", "izin", "alpa", "prestasi"];
  const rows = [headers.join(",")];
  if (allStudents.length > 0) {
    allStudents.forEach(s => {
      const cols = [s.nisn || "", s.nama || "", ...mapelKeys.map(() => ""), "", "", "", ""];
      rows.push(cols.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(","));
    });
  } else {
    const sample = ["0012345678", "CONTOH NAMA SISWA", ...mapelKeys.map(() => "85"), "1", "0", "0", "Pramuka"];
    rows.push(sample.map(v => '"' + String(v) + '"').join(","));
  }
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `Template_Nilai_Kelas_${kelas}_${sem.toUpperCase()}.csv`;
  link.click();
}

function handleNilaiCSVFileSelect(e) {
  const file = e.target.files[0];
  const preview = document.getElementById("csv-nilai-preview");
  const btn = document.getElementById("btn-confirm-import-nilai");
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const lines = ev.target.result.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) { preview.textContent = "File CSV kosong atau tidak memiliki baris data."; btn.disabled = true; return; }
    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());
    if (!headers.includes("nisn")) { preview.textContent = "Kolom wajib 'nisn' tidak ditemukan pada baris header CSV."; btn.disabled = true; return; }
    parsedImportNilaiRows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCSVLine(lines[i]); const obj = {};
      headers.forEach((h, idx) => { obj[h] = cols[idx] !== undefined ? cols[idx].trim() : ""; });
      parsedImportNilaiRows.push(obj);
    }
    const kelas = document.getElementById("import-nilai-kelas")?.value || "1";
    const sem = document.getElementById("import-nilai-semester")?.value === "s2" ? "Semester 2 (Genap)" : "Semester 1 (Ganjil)";
    preview.textContent = `Ditemukan ${parsedImportNilaiRows.length} baris data untuk Kelas ${kelas} — ${sem}.`;
    btn.disabled = parsedImportNilaiRows.length === 0;
  };
  reader.readAsText(file, "UTF-8");
}

async function handleConfirmImportNilai() {
  const session = getSession();
  const kelas = document.getElementById("import-nilai-kelas")?.value || "1";
  const semester = document.getElementById("import-nilai-semester")?.value || "s1";
  const btn = document.getElementById("btn-confirm-import-nilai");
  const rep = document.getElementById("csv-nilai-report");
  if (!parsedImportNilaiRows.length) return;
  btn.disabled = true; btn.textContent = "Mengimpor Nilai...";
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "import_nilai", pin: session.pin, kelas, semester, mapel_keys: MAPEL_LIST.map(m => m.key), rows: parsedImportNilaiRows })
    });
    const data = await res.json();
    if (data.ok) {
      showToast(data.message, "success");
      if (rep) {
        if (Array.isArray(data.skipped_details) && data.skipped_details.length) {
          rep.textContent = "Detail Baris Dilewati:\n- " + data.skipped_details.join("\n- ");
          rep.classList.remove("hidden");
        } else {
          rep.textContent = "Semua baris berhasil diproses tanpa error.";
          rep.classList.remove("hidden");
        }
      }
    } else showToast(data.message || "Gagal mengimpor nilai CSV.", "error");
  } catch (err) { showToast("Error saat impor nilai: " + err.message, "error"); }
  finally { btn.disabled = false; btn.textContent = "Mulai Impor Nilai"; }
}

// === KELOLA & ATUR URUTAN MATA PELAJARAN ===
function openMapelModal() { renderMapelManager(); document.getElementById("modal-mapel").classList.remove("hidden"); }
function closeMapelModal() { document.getElementById("modal-mapel").classList.add("hidden"); }

function renderMapelManager() {
  const tbody = document.getElementById("mapel-manager-tbody");
  if (!tbody) return;
  if (!MAPEL_LIST.length) { tbody.innerHTML = '<tr><td colspan="4" class="px-3 py-4 text-center text-slate-500">Belum ada mata pelajaran.</td></tr>'; return; }
  tbody.innerHTML = MAPEL_LIST.map((m, idx) => `
    <tr class="border-b border-slate-100 hover:bg-slate-50">
      <td class="px-2 py-2 text-center whitespace-nowrap">
        <button type="button" onclick="moveMapelItem(${idx}, -1)" ${idx === 0 ? "disabled" : ""} title="Naikkan urutan" class="px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-30">&uarr;</button>
        <button type="button" onclick="moveMapelItem(${idx}, 1)" ${idx === MAPEL_LIST.length - 1 ? "disabled" : ""} title="Turunkan urutan" class="px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-30">&darr;</button>
      </td>
      <td class="px-2 py-2 font-mono text-[11px] text-slate-600">${m.key}</td>
      <td class="px-2 py-2">
        <input type="text" id="edit-mapel-label-${idx}" value="${String(m.label).replace(/"/g, "&quot;")}"
          class="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
      </td>
      <td class="px-2 py-2 text-right whitespace-nowrap space-x-1">
        <button type="button" onclick="updateMapelItem(${idx})" class="px-2 py-1 text-[11px] font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition">Simpan</button>
        <button type="button" onclick="deleteMapelItem(${idx})" class="px-2 py-1 text-[11px] font-medium bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg transition">Hapus</button>
      </td>
    </tr>
  `).join("");
}

async function moveMapelItem(idx, direction) {
  const target = idx + direction;
  if (target < 0 || target >= MAPEL_LIST.length) return;
  const temp = MAPEL_LIST[idx]; MAPEL_LIST[idx] = MAPEL_LIST[target]; MAPEL_LIST[target] = temp;
  await saveMapelListToServer();
}
async function addMapelItem() {
  const keyEl = document.getElementById("new-mapel-key"); const labelEl = document.getElementById("new-mapel-label");
  const key = (keyEl?.value || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const label = (labelEl?.value || "").trim();
  if (!key || !label) return showToast("Kode dan Nama Mata Pelajaran wajib diisi.", "error");
  if (MAPEL_LIST.some(m => m.key === key)) return showToast(`Kode "${key}" sudah ada.`, "error");
  MAPEL_LIST.push({ key, label }); keyEl.value = ""; labelEl.value = "";
  await saveMapelListToServer();
}
async function updateMapelItem(idx) {
  const newLabel = (document.getElementById(`edit-mapel-label-${idx}`)?.value || "").trim();
  if (!newLabel) return showToast("Nama mata pelajaran tidak boleh kosong.", "error");
  MAPEL_LIST[idx].label = newLabel; await saveMapelListToServer();
}
async function deleteMapelItem(idx) {
  const item = MAPEL_LIST[idx]; if (!item) return;
  if (!confirm(`Hapus mata pelajaran "${item.label}"?\nData nilai lama siswa tetap aman.`)) return;
  MAPEL_LIST.splice(idx, 1); await saveMapelListToServer();
}
async function saveMapelListToServer() {
  renderMapelManager();
  const session = getSession(); const mapelJson = JSON.stringify(MAPEL_LIST);
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "save_settings", pin: session.pin, settings: { mapel_list: mapelJson } })
    });
    const data = await res.json();
    if (data.ok) { schoolProfile.mapel_list = mapelJson; showToast("Daftar & urutan mapel berhasil disimpan!", "success"); }
    else showToast(data.message || "Gagal menyimpan daftar mapel.", "error");
  } catch (err) { showToast("Error saat menyimpan mapel: " + err.message, "error"); }
}

// Modal Pengaturan Identitas, Kop Logo, Kepsek & Ubah PIN
function openSettingsModal() {
  const f = document.getElementById("form-settings");
  f.nama_sekolah.value = schoolProfile.nama_sekolah || window.APP_CONFIG.schoolName;
  f.yayasan.value = schoolProfile.yayasan || window.APP_CONFIG.foundation;
  f.alamat_sekolah.value = schoolProfile.alamat_sekolah || window.APP_CONFIG.address;
  f.npsn.value = schoolProfile.npsn || window.APP_CONFIG.npsn;
  f.logo_yayasan_url.value = schoolProfile.logo_yayasan_url || "";
  f.logo_sekolah_url.value = schoolProfile.logo_sekolah_url || "";
  f.kepala_sekolah.value = schoolProfile.kepala_sekolah || "";
  f.nip_kepsek.value = schoolProfile.nip_kepsek || "";
  f.kota_surat.value = schoolProfile.kota_surat || "Patrol";
  document.getElementById("form-change-pin")?.reset();
  document.getElementById("modal-settings").classList.remove("hidden");
}
function closeSettingsModal() { document.getElementById("modal-settings").classList.add("hidden"); }

async function handleSaveSettings(e) {
  e.preventDefault();
  const session = getSession(); const f = e.target;
  const settings = {
    nama_sekolah: f.nama_sekolah.value.trim(), yayasan: f.yayasan.value.trim(),
    alamat_sekolah: f.alamat_sekolah.value.trim(), npsn: f.npsn.value.trim(),
    logo_yayasan_url: f.logo_yayasan_url.value.trim(), logo_sekolah_url: f.logo_sekolah_url.value.trim(),
    kepala_sekolah: f.kepala_sekolah.value.trim(), nip_kepsek: f.nip_kepsek.value.trim(),
    kota_surat: f.kota_surat.value.trim() || "Patrol"
  };
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "save_settings", pin: session.pin, settings })
    });
    const data = await res.json();
    if (data.ok) {
      schoolProfile = Object.assign(schoolProfile, settings);
      const hdr = document.getElementById("hdr-school-name"); if (hdr) hdr.textContent = settings.nama_sekolah;
      showToast("Pengaturan identitas sekolah, logo & Kepsek disimpan!", "success");
      closeSettingsModal();
    } else showToast(data.message || "Gagal menyimpan pengaturan.", "error");
  } catch (err) { showToast("Error saat menyimpan pengaturan: " + err.message, "error"); }
}

async function handleChangePin(e) {
  e.preventDefault();
  const session = getSession();
  const f = e.target;
  const newAdmin = f.new_pin_admin.value.trim();
  const newViewer = f.new_pin_viewer.value.trim();
  if (!newAdmin && !newViewer) return showToast("Isi minimal satu kolom PIN baru.", "error");
  if (!confirm("Yakin ingin mengubah PIN akses sistem?")) return;
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "change_pin", pin: session.pin, new_pin_admin: newAdmin, new_pin_viewer: newViewer })
    });
    const data = await res.json();
    if (data.ok) {
      if (newAdmin) {
        session.pin = newAdmin;
        setSession(session);
      }
      showToast(data.message, "success");
      f.reset();
    } else showToast(data.message || "Gagal mengubah PIN.", "error");
  } catch (err) { showToast("Error ubah PIN: " + err.message, "error"); }
}

async function triggerBackup() {
  const session = getSession();
  if (!confirm("Buat salinan cadangan (backup) seluruh database Buku Induk ke Google Drive sekarang?")) return;
  showToast("Membuat salinan backup di Google Drive...", "info");
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "backup", pin: session.pin })
    });
    const data = await res.json();
    if (data.ok) showToast(data.message, "success");
    else showToast(data.message || "Gagal membuat backup.", "error");
  } catch (err) { showToast("Error backup: " + err.message, "error"); }
}

function readStudentForm(form) {
  const data = {
    angkatan: form.angkatan.value.trim(), nis: form.nis.value.trim(),
    nisn: form.nisn.value.trim(), nik: form.nik.value.trim(),
    nama: form.nama.value.trim(), jk: form.jk.value,
    tempat_lahir: form.tempat_lahir.value.trim(), tanggal_lahir: form.tanggal_lahir.value,
    agama: form.agama.value, alamat: form.alamat.value.trim(),
    nama_ayah: form.nama_ayah.value.trim(), nama_ibu: form.nama_ibu.value.trim(),
    telepon: form.telepon.value.trim(), asal_sekolah: form.asal_sekolah?.value.trim() || "",
    foto_url: form.foto_url?.value.trim() || "", catatan_mutasi: form.catatan_mutasi?.value.trim() || "",
    status: form.status?.value || "Aktif"
  };
  EXTRA_KEYS.forEach(k => { data[k] = form[k] ? form[k].value.trim() : ""; });
  return data;
}

function openAddModal() { const st = document.getElementById("add-foto-status"); if (st) st.textContent = ""; document.getElementById("modal-add").classList.remove("hidden"); }
function closeAddModal() { document.getElementById("modal-add").classList.add("hidden"); }

async function handleSaveStudent(e) {
  e.preventDefault();
  const session = getSession();
  const payload = Object.assign({ action: "save", pin: session.pin }, readStudentForm(e.target));
  if (!/^\d{10}$/.test(payload.nisn)) return showToast("NISN wajib 10 digit angka (standar Dapodik).", "error");
  if (!/^\d{16}$/.test(payload.nik)) return showToast("NIK wajib 16 digit angka (standar Dapodik).", "error");
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (data.ok) { showToast("Data siswa berhasil disimpan!", "success"); e.target.reset(); closeAddModal(); await loadAngkatanList(); loadStudents(); }
    else showToast(data.message || "Gagal menyimpan data.", "error");
  } catch (err) { showToast("Error koneksi saat menyimpan: " + err.message, "error"); }
}

function openEditModal(nisn, angkatan) {
  const s = allStudents.find(item => String(item.nisn) === String(nisn) && (!angkatan || String(item.angkatan) === String(angkatan)));
  if (!s) return showToast("Data siswa tidak ditemukan.", "error");
  const form = document.getElementById("form-edit-student");
  form.angkatan.value = s.angkatan || "2026"; form.nisn_lama.value = s.nisn || "";
  form.nis.value = s.nis || ""; form.nisn.value = s.nisn || ""; form.nik.value = s.nik || "";
  form.nama.value = s.nama || ""; form.jk.value = s.jk || "L"; form.agama.value = s.agama || "Islam";
  form.tempat_lahir.value = s.tempat_lahir || ""; form.tanggal_lahir.value = s.tanggal_lahir || "";
  form.alamat.value = s.alamat || ""; form.nama_ayah.value = s.nama_ayah || ""; form.nama_ibu.value = s.nama_ibu || "";
  form.telepon.value = s.telepon || ""; form.asal_sekolah.value = s.asal_sekolah || "";
  form.foto_url.value = s.foto_url || ""; form.status.value = s.status || "Aktif";
  form.catatan_mutasi.value = s.catatan_mutasi || "";
  EXTRA_KEYS.forEach(k => { if (form[k]) form[k].value = s[k] || ""; });
  const st = document.getElementById("edit-foto-status"); if (st) st.textContent = "";
  document.getElementById("modal-edit").classList.remove("hidden");
}
function closeEditModal() { document.getElementById("modal-edit").classList.add("hidden"); }

async function handleUpdateStudent(e) {
  e.preventDefault();
  const session = getSession(); const form = e.target;
  const payload = Object.assign({ action: "update", pin: session.pin, nisn_lama: form.nisn_lama.value.trim() }, readStudentForm(form));
  if (!/^\d{10}$/.test(payload.nisn)) return showToast("NISN wajib 10 digit angka.", "error");
  if (!/^\d{16}$/.test(payload.nik)) return showToast("NIK wajib 16 digit angka.", "error");
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (data.ok) { showToast("Perubahan data siswa berhasil disimpan!", "success"); closeEditModal(); loadStudents(); }
    else showToast(data.message || "Gagal memperbarui data.", "error");
  } catch (err) { showToast("Error koneksi saat memperbarui: " + err.message, "error"); }
}

function openDeleteModal(nisn, nama, angkatan) {
  document.getElementById("del-nisn").value = nisn;
  document.getElementById("del-angkatan").value = angkatan || document.getElementById("filter-angkatan")?.value || "2026";
  document.getElementById("del-student-name").textContent = nama + " (NISN: " + nisn + ")";
  document.getElementById("del-confirm-input").value = "";
  document.getElementById("modal-delete").classList.remove("hidden");
}
function closeDeleteModal() { document.getElementById("modal-delete").classList.add("hidden"); }

async function handleConfirmDelete(e) {
  e.preventDefault();
  if (document.getElementById("del-confirm-input").value.trim() !== "HAPUS") return showToast("Ketik kata HAPUS dengan huruf besar.", "error");
  const session = getSession();
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "delete", pin: session.pin, nisn: document.getElementById("del-nisn").value, angkatan: document.getElementById("del-angkatan").value })
    });
    const data = await res.json();
    if (data.ok) { showToast("Data siswa dihapus & no_urut dirapikan.", "success"); closeDeleteModal(); loadStudents(); }
    else showToast(data.message || "Gagal menghapus data.", "error");
  } catch (err) { showToast("Error saat menghapus: " + err.message, "error"); }
}

// === MODAL NILAI, KEHADIRAN, PRESTASI & KENAIKAN KELAS ===
function normalizeNilaiSemester(raw) {
  if (!raw || typeof raw !== "object") return { s1: {}, s2: {}, _kenaikan: {} };
  if (raw.s1 || raw.s2) return { s1: raw.s1 || {}, s2: raw.s2 || {}, _kenaikan: raw._kenaikan || {} };
  return { s1: raw, s2: {}, _kenaikan: {} };
}

function captureActiveSemesterToState() {
  const semObj = currentNilaiState[activeNilaiSemester] || {};
  document.querySelectorAll("#nilai-tbody input[data-mapel]").forEach(inp => {
    const m = inp.getAttribute("data-mapel"); const k = inp.getAttribute("data-kelas");
    if (!semObj[m]) semObj[m] = {}; semObj[m][k] = inp.value.trim();
  });
  const absenObj = {};
  document.querySelectorAll("#absen-tbody input[data-absen]").forEach(inp => {
    const a = inp.getAttribute("data-absen"); const k = inp.getAttribute("data-kelas");
    if (!absenObj[a]) absenObj[a] = {}; absenObj[a][k] = inp.value.trim();
  });
  semObj._kehadiran = absenObj;
  semObj._prestasi = (document.getElementById("prestasi-input")?.value || "").trim();
  currentNilaiState[activeNilaiSemester] = semObj;
  const naikObj = {};
  document.querySelectorAll("#kenaikan-tbody select[data-kenaikan-kelas]").forEach(sel => { naikObj[sel.getAttribute("data-kenaikan-kelas")] = sel.value; });
  currentNilaiState._kenaikan = naikObj;
}

function renderSemesterInputs() {
  const semData = currentNilaiState[activeNilaiSemester] || {};
  const label = activeNilaiSemester === "s1" ? "Semester 1 (Ganjil)" : "Semester 2 (Genap)";
  const t1 = document.getElementById("tab-sem-1"); const t2 = document.getElementById("tab-sem-2");
  if (t1 && t2) {
    if (activeNilaiSemester === "s1") { t1.className = "px-3 py-1.5 bg-indigo-900 text-white transition"; t2.className = "px-3 py-1.5 bg-white text-slate-700 hover:bg-slate-50 transition"; }
    else { t2.className = "px-3 py-1.5 bg-indigo-900 text-white transition"; t1.className = "px-3 py-1.5 bg-white text-slate-700 hover:bg-slate-50 transition"; }
  }
  ["lbl-sem-aktif-1", "lbl-sem-aktif-2", "lbl-sem-aktif-3"].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = label; });

  document.getElementById("nilai-tbody").innerHTML = MAPEL_LIST.map(m => `
    <tr class="border-b border-slate-100">
      <td class="px-2 py-1.5 text-xs font-medium text-slate-800">${m.label}</td>
      ${[1,2,3,4,5,6].map(k => {
        const val = (semData[m.key] && semData[m.key][k] !== undefined) ? semData[m.key][k] : "";
        return `<td class="px-1 py-1"><input type="number" min="0" max="100" data-mapel="${m.key}" data-kelas="${k}" value="${val}" class="w-12 sm:w-14 text-center border border-slate-300 rounded px-1 py-1 text-xs"></td>`;
      }).join("")}
    </tr>
  `).join("");

  const absen = semData._kehadiran || {};
  document.getElementById("absen-tbody").innerHTML = [
    { key: "sakit", label: "Sakit (hari)" }, { key: "izin", label: "Izin (hari)" }, { key: "alpa", label: "Tanpa Keterangan / Alpa (hari)" }
  ].map(a => `
    <tr class="border-b border-slate-100">
      <td class="px-2 py-1.5 text-xs font-medium text-slate-800">${a.label}</td>
      ${[1,2,3,4,5,6].map(k => {
        const val = (absen[a.key] && absen[a.key][k] !== undefined) ? absen[a.key][k] : "";
        return `<td class="px-1 py-1"><input type="number" min="0" data-absen="${a.key}" data-kelas="${k}" value="${val}" class="w-12 sm:w-14 text-center border border-slate-300 rounded px-1 py-1 text-xs"></td>`;
      }).join("")}
    </tr>
  `).join("");

  const naik = currentNilaiState._kenaikan || {};
  document.getElementById("kenaikan-tbody").innerHTML = `
    <tr class="border-b border-slate-100">
      <td class="px-2 py-1.5 text-xs font-medium text-slate-800">Status</td>
      ${[1,2,3,4,5,6].map(k => {
        const v = naik[k] || "";
        return `<td class="px-1 py-1 text-center">
          <select data-kenaikan-kelas="${k}" class="border border-slate-300 rounded px-1 py-1 text-[11px] bg-white">
            <option value="" ${v === "" ? "selected" : ""}>-</option>
            ${k < 6
              ? `<option value="Naik" ${v === "Naik" ? "selected" : ""}>Naik</option><option value="Tinggal" ${v === "Tinggal" ? "selected" : ""}>Tinggal</option>`
              : `<option value="Lulus" ${v === "Lulus" ? "selected" : ""}>Lulus</option><option value="Tidak Lulus" ${v === "Tidak Lulus" ? "selected" : ""}>Tdk Lulus</option>`
            }
          </select>
        </td>`;
      }).join("")}
    </tr>
  `;
  const prestasiEl = document.getElementById("prestasi-input"); if (prestasiEl) prestasiEl.value = semData._prestasi || "";
}

function switchNilaiSemester(sem) {
  if (sem === activeNilaiSemester) return;
  captureActiveSemesterToState(); activeNilaiSemester = sem; renderSemesterInputs();
}

async function openNilaiModal(nisn, nama) {
  const session = getSession();
  document.getElementById("nilai-nisn").value = nisn;
  document.getElementById("nilai-student-name").textContent = nama + " (NISN: " + nisn + ")";
  document.getElementById("nilai-tbody").innerHTML = '<tr><td colspan="7" class="p-4 text-center text-xs text-slate-500">Memuat data nilai &amp; kehadiran...</td></tr>';
  document.getElementById("modal-nilai").classList.remove("hidden");
  let existing = {};
  try {
    const res = await jsonpRequest({ action: "get_nilai", pin: session.pin, nisn });
    if (res && res.ok && res.data) existing = res.data;
  } catch (e) {}
  currentNilaiState = normalizeNilaiSemester(existing);
  activeNilaiSemester = "s1";
  renderSemesterInputs();
}
function closeNilaiModal() { document.getElementById("modal-nilai").classList.add("hidden"); }

async function handleSaveNilai(e) {
  e.preventDefault();
  captureActiveSemesterToState();
  const session = getSession(); const nisn = document.getElementById("nilai-nisn").value;
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "save_nilai", pin: session.pin, nisn, nilai: currentNilaiState })
    });
    const data = await res.json();
    if (data.ok) { showToast("Nilai, kehadiran, prestasi & kenaikan kelas disimpan!", "success"); closeNilaiModal(); }
    else showToast(data.message || "Gagal menyimpan data.", "error");
  } catch (err) { showToast("Error saat menyimpan: " + err.message, "error"); }
}

// === IMPOR MASSAL CSV SISWA (TEMPLATE LENGKAP + DETAIL REPORT v2.7) ===
function openImportModal() {
  parsedImportRows = [];
  const fileEl = document.getElementById("csv-file-input"); if (fileEl) fileEl.value = "";
  const preview = document.getElementById("csv-preview"); if (preview) preview.textContent = "Pilih file CSV untuk melihat pratinjau jumlah baris.";
  const rep = document.getElementById("csv-import-report"); if (rep) { rep.classList.add("hidden"); rep.textContent = ""; }
  document.getElementById("btn-confirm-import").disabled = true;
  document.getElementById("modal-import").classList.remove("hidden");
}
function closeImportModal() { document.getElementById("modal-import").classList.add("hidden"); }

function downloadCSVTemplate() {
  const headers = ["angkatan","nis","nisn","nik","nama","jk","tempat_lahir","tanggal_lahir","agama","alamat","nama_ayah","nama_ibu","telepon","asal_sekolah","foto_url","catatan_mutasi","status", ...EXTRA_KEYS];
  const sampleMap = {
    angkatan: "2026", nis: "26001", nisn: "0012345678", nik: "3212080101190001",
    nama: "CONTOH NAMA SISWA", jk: "L", tempat_lahir: "Indramayu", tanggal_lahir: "2019-01-15",
    agama: "Islam", alamat: "Jl. Raya Patrol", nama_ayah: "NAMA AYAH", nama_ibu: "NAMA IBU",
    telepon: "081234567890", asal_sekolah: "TK Global Mandiri", foto_url: "", catatan_mutasi: "", status: "Aktif",
    anak_ke: "1", jml_saudara: "1", kewarganegaraan: "WNI", bahasa_rumah: "Indonesia", status_anak: "Lengkap",
    gol_darah: "O", tinggi_badan: "115", berat_badan: "22", riwayat_penyakit: "Tidak ada",
    pend_ayah: "SMA", pekerjaan_ayah: "Wiraswasta", penghasilan_ayah: "Rp 2jt - 5jt",
    pend_ibu: "SMA", pekerjaan_ibu: "IRT", penghasilan_ibu: "-",
    nama_wali: "", pekerjaan_wali: "", alamat_wali: "", tgl_masuk: "2026-07-13", diterima_kelas: "1", tgl_keluar: ""
  };
  const sample = headers.map(h => '"' + (sampleMap[h] || "") + '"').join(",");
  const csv = headers.join(",") + "\n" + sample;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Template_Impor_Siswa_Lengkap_SD_GMP.csv";
  link.click();
}

function parseCSVLine(line) {
  const res = []; let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
    else if (ch === ',' && !inQuotes) { res.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  res.push(cur.trim());
  return res;
}

function handleCSVFileSelect(e) {
  const file = e.target.files[0];
  const preview = document.getElementById("csv-preview");
  const btn = document.getElementById("btn-confirm-import");
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const lines = ev.target.result.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) { preview.textContent = "File CSV kosong."; btn.disabled = true; return; }
    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase());
    parsedImportRows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCSVLine(lines[i]); const obj = {};
      headers.forEach((h, idx) => { obj[h] = cols[idx] || ""; });
      parsedImportRows.push(obj);
    }
    const ang = document.getElementById("filter-angkatan")?.value;
    preview.textContent = `Ditemukan ${parsedImportRows.length} baris data siap diimpor (Angkatan default: ${ang && ang !== "ALL" ? ang : "2026"}).`;
    btn.disabled = parsedImportRows.length === 0;
  };
  reader.readAsText(file, "UTF-8");
}

async function handleConfirmImport() {
  const session = getSession();
  const angVal = document.getElementById("filter-angkatan")?.value;
  const angkatanDefault = angVal && angVal !== "ALL" ? angVal : "2026";
  const btn = document.getElementById("btn-confirm-import");
  const rep = document.getElementById("csv-import-report");
  if (!parsedImportRows.length) return;
  btn.disabled = true; btn.textContent = "Mengimpor...";
  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "import", pin: session.pin, angkatan: angkatanDefault, rows: parsedImportRows })
    });
    const data = await res.json();
    if (data.ok) {
      showToast(data.message, "success");
      if (rep) {
        if (Array.isArray(data.skipped_details) && data.skipped_details.length) {
          rep.textContent = "Detail Baris Dilewati:\n- " + data.skipped_details.join("\n- ");
          rep.classList.remove("hidden");
        } else {
          rep.textContent = "Semua baris berhasil ditambahkan tanpa ada yang dilewati.";
          rep.classList.remove("hidden");
        }
      }
      await loadAngkatanList();
      loadStudents();
    } else showToast(data.message || "Gagal mengimpor CSV.", "error");
  } catch (err) { showToast("Error saat impor CSV: " + err.message, "error"); }
  finally { btn.disabled = false; btn.textContent = "Mulai Impor Data"; }
}

function exportCSV() {
  if (!allStudents.length) return showToast("Tidak ada data untuk diekspor.", "error");
  const headers = ["no_urut","angkatan","nis","nisn","nik","nama","jk","tempat_lahir","tanggal_lahir","agama","alamat","nama_ayah","nama_ibu","telepon","asal_sekolah","foto_url","catatan_mutasi","status", ...EXTRA_KEYS];
  const rows = [headers.join(",")];
  allStudents.forEach(s => { rows.push(headers.map(h => '"' + String(s[h] || "").replace(/"/g, '""') + '"').join(",")); });
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Buku_Induk_SD_Global_Mandiri_Patrol.csv";
  link.click();
}

// Kop Surat Bergambar
function renderKopSuratHTML(subTitle) {
  const cfg = getEffectiveSchoolConfig();
  const logoLeft = cfg.logoYayasan ? `<img src="${cfg.logoYayasan}" alt="Logo Yayasan" class="kop-logo">` : "";
  const logoRight = cfg.logoSekolah ? `<img src="${cfg.logoSekolah}" alt="Logo Sekolah" class="kop-logo">` : "";
  return `
    <header class="border-b-2 border-black pb-3 mb-4 flex items-center justify-between gap-4">
      <div class="w-16 flex-shrink-0 flex justify-start">${logoLeft}</div>
      <div class="text-center flex-1">
        <div class="text-xs font-semibold uppercase tracking-wide">${cfg.foundation}</div>
        <h2 class="text-xl font-bold uppercase">${cfg.schoolName}</h2>
        <div class="text-xs">${cfg.address} &middot; NPSN: ${cfg.npsn}</div>
        <div class="mt-1 font-bold text-sm underline uppercase">${subTitle}</div>
      </div>
      <div class="w-16 flex-shrink-0 flex justify-end">${logoRight}</div>
    </header>
  `;
}

// Lembar Cetak Buku Induk (v2.7 — with Watermark)
function renderBukuIndukHTML(d, rawNilai = {}) {
  const cfg = getEffectiveSchoolConfig();
  const sem = normalizeNilaiSemester(rawNilai);
  const s1 = sem.s1 || {}; const s2 = sem.s2 || {}; const naik = sem._kenaikan || {};
  const watermark = getPrintWatermarkText();

  const photoSrc = formatDrivePhotoUrl(d.foto_url);
  const photoHtml = photoSrc
    ? `<img src="${photoSrc}" alt="Foto" class="w-20 h-28 object-cover border border-black">`
    : `<div class="w-20 h-28 border border-black flex items-center justify-center text-[9px] text-slate-500 text-center p-1">Pas Foto<br>3 &times; 4</div>`;

  const nilaiRows = MAPEL_LIST.map(m => `
    <tr>
      <td class="border border-black px-1.5 py-1 text-left">${m.label}</td>
      ${[1,2,3,4,5,6].map(k => `<td class="border border-black px-1 py-1">${(s1[m.key] && s1[m.key][k]) || ""}</td><td class="border border-black px-1 py-1">${(s2[m.key] && s2[m.key][k]) || ""}</td>`).join("")}
    </tr>
  `).join("");

  const a1 = s1._kehadiran || {}; const a2 = s2._kehadiran || {};
  const absenRows = [
    { key: "sakit", label: "Sakit (hari)" }, { key: "izin", label: "Izin (hari)" }, { key: "alpa", label: "Alpa (hari)" }
  ].map(a => `
    <tr>
      <td class="border border-black px-1.5 py-1 text-left">${a.label}</td>
      ${[1,2,3,4,5,6].map(k => `<td class="border border-black px-1 py-1">${(a1[a.key] && a1[a.key][k]) || ""}</td><td class="border border-black px-1 py-1">${(a2[a.key] && a2[a.key][k]) || ""}</td>`).join("")}
    </tr>
  `).join("");

  const p1 = (s1._prestasi || "").trim() || "-";
  const p2 = (s2._prestasi || "").trim() || "-";
  const tglCetak = formatTanggalIndo(new Date());

  return `
  <article class="print-sheet bg-white border border-slate-200 shadow-sm p-7">
    ${renderKopSuratHTML("LEMBAR BUKU INDUK REGISTER PESERTA DIDIK")}
    <div class="flex justify-between items-start mb-3 text-[11px]">
      <div class="space-y-0.5">
        <div><strong>Nomor Induk Siswa (NIS):</strong> ${d.nis || "-"}</div>
        <div><strong>NISN:</strong> ${d.nisn || "-"}</div>
        <div><strong>Status Siswa:</strong> ${d.status || "Aktif"} ${d.tgl_keluar ? `(Tgl. Keluar: ${d.tgl_keluar})` : ""}</div>
      </div>
      ${photoHtml}
    </div>
    <h3 class="font-bold text-[11px] uppercase bg-slate-100 px-2 py-1 border border-black mb-1.5">A. Keterangan Tentang Diri Peserta Didik</h3>
    <table class="text-[11px] mb-3 border border-black w-full border-collapse">
      <tbody>
        <tr><td class="border border-black px-2 py-1 w-1/3">1. Nama Lengkap</td><td class="border border-black px-2 py-1 font-semibold">${d.nama || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">2. NIK</td><td class="border border-black px-2 py-1">${d.nik || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">3. Jenis Kelamin / Agama</td><td class="border border-black px-2 py-1">${d.jk || "-"} / ${d.agama || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">4. Tempat, Tanggal Lahir</td><td class="border border-black px-2 py-1">${d.tempat_lahir || "-"}, ${d.tanggal_lahir || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">5. Kewarganegaraan / Bahasa</td><td class="border border-black px-2 py-1">${d.kewarganegaraan || "WNI"} / ${d.bahasa_rumah || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">6. Anak ke- / Jml. Saudara / Status</td><td class="border border-black px-2 py-1">${d.anak_ke || "-"} / ${d.jml_saudara || "-"} / ${d.status_anak || "Lengkap"}</td></tr>
        <tr><td class="border border-black px-2 py-1">7. Alamat Lengkap</td><td class="border border-black px-2 py-1">${d.alamat || "-"}</td></tr>
      </tbody>
    </table>

    <h3 class="font-bold text-[11px] uppercase bg-slate-100 px-2 py-1 border border-black mb-1.5">B. Keterangan Jasmani / Kesehatan</h3>
    <table class="text-[11px] mb-3 border border-black w-full border-collapse">
      <tbody>
        <tr>
          <td class="border border-black px-2 py-1 w-1/4">Gol. Darah: <strong>${d.gol_darah || "-"}</strong></td>
          <td class="border border-black px-2 py-1 w-1/4">Tinggi: <strong>${d.tinggi_badan ? d.tinggi_badan + " cm" : "-"}</strong></td>
          <td class="border border-black px-2 py-1 w-1/4">Berat: <strong>${d.berat_badan ? d.berat_badan + " kg" : "-"}</strong></td>
          <td class="border border-black px-2 py-1 w-1/4">Penyakit: <strong>${d.riwayat_penyakit || "-"}</strong></td>
        </tr>
      </tbody>
    </table>

    <h3 class="font-bold text-[11px] uppercase bg-slate-100 px-2 py-1 border border-black mb-1.5">C. Keterangan Orang Tua / Wali</h3>
    <table class="text-[11px] mb-3 border border-black w-full border-collapse">
      <tbody>
        <tr><td class="border border-black px-2 py-1 w-1/3">8. Nama Ayah / Pendidikan</td><td class="border border-black px-2 py-1">${d.nama_ayah || "-"} / ${d.pend_ayah || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">9. Pekerjaan / Penghasilan Ayah</td><td class="border border-black px-2 py-1">${d.pekerjaan_ayah || "-"} / ${d.penghasilan_ayah || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">10. Nama Ibu / Pendidikan</td><td class="border border-black px-2 py-1">${d.nama_ibu || "-"} / ${d.pend_ibu || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">11. Pekerjaan / Penghasilan Ibu</td><td class="border border-black px-2 py-1">${d.pekerjaan_ibu || "-"} / ${d.penghasilan_ibu || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">12. No. Telepon / HP Aktif</td><td class="border border-black px-2 py-1">${d.telepon || "-"}</td></tr>
        ${d.nama_wali ? `<tr><td class="border border-black px-2 py-1">13. Wali (Pekerjaan / Alamat)</td><td class="border border-black px-2 py-1">${d.nama_wali} (${d.pekerjaan_wali || "-"} / ${d.alamat_wali || "-"})</td></tr>` : ""}
      </tbody>
    </table>

    <h3 class="font-bold text-[11px] uppercase bg-slate-100 px-2 py-1 border border-black mb-1.5">D. Keterangan Pendidikan Sebelumnya &amp; Mutasi</h3>
    <table class="text-[11px] mb-2 border border-black w-full border-collapse">
      <tbody>
        <tr><td class="border border-black px-2 py-1 w-1/3">14. Tahun Masuk / Diterima di Kelas</td><td class="border border-black px-2 py-1">${d.angkatan || "-"} (Tgl: ${d.tgl_masuk || "-"}) / Kelas ${d.diterima_kelas || "1"}</td></tr>
        <tr><td class="border border-black px-2 py-1">15. Asal TK / PAUD / Sekolah</td><td class="border border-black px-2 py-1">${d.asal_sekolah || "-"}</td></tr>
        <tr><td class="border border-black px-2 py-1">16. Catatan Mutasi / Kelulusan (No. Ijazah)</td><td class="border border-black px-2 py-1">${d.catatan_mutasi || "-"}</td></tr>
      </tbody>
    </table>
    <div class="page-footer-print">Hal 1/2 &middot; ${d.nama || ""} &middot; ${watermark}</div>
  </article>

  <article class="print-sheet bg-white border border-slate-200 shadow-sm p-7">
    <h3 class="font-bold text-xs uppercase bg-slate-100 px-2 py-1 border border-black mb-2">E. Rekapitulasi Nilai Kurikulum Merdeka Per Semester (Kelas I–VI)</h3>
    <table class="text-[10px] border border-black mb-4 text-center w-full border-collapse">
      <thead class="bg-slate-50">
        <tr>
          <th rowspan="2" class="border border-black px-1.5 py-1 text-left">Mata Pelajaran</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 1</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 2</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 3</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 4</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 5</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 6</th>
        </tr>
        <tr>${[1,2,3,4,5,6].map(() => `<th class="border border-black px-1 py-0.5">S1</th><th class="border border-black px-1 py-0.5">S2</th>`).join("")}</tr>
      </thead>
      <tbody>${nilaiRows}</tbody>
    </table>

    <h3 class="font-bold text-xs uppercase bg-slate-100 px-2 py-1 border border-black mb-2">F. Ketidakhadiran (Hari), Kenaikan Kelas &amp; Catatan Prestasi</h3>
    <table class="text-[10px] border border-black mb-3 text-center w-full border-collapse">
      <thead class="bg-slate-50">
        <tr>
          <th rowspan="2" class="border border-black px-1.5 py-1 text-left w-1/4">Ketidakhadiran</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 1</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 2</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 3</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 4</th>
          <th colspan="2" class="border border-black px-1 py-0.5">Kls 5</th><th colspan="2" class="border border-black px-1 py-0.5">Kls 6</th>
        </tr>
        <tr>${[1,2,3,4,5,6].map(() => `<th class="border border-black px-1 py-0.5">S1</th><th class="border border-black px-1 py-0.5">S2</th>`).join("")}</tr>
      </thead>
      <tbody>
        ${absenRows}
        <tr class="bg-slate-50 font-semibold">
          <td class="border border-black px-1.5 py-1 text-left">Keputusan Naik / Lulus</td>
          ${[1,2,3,4,5,6].map(k => `<td colspan="2" class="border border-black px-1 py-1">${naik[k] || "-"}</td>`).join("")}
        </tr>
      </tbody>
    </table>
    <div class="grid grid-cols-2 gap-3 mb-5 text-[10px]">
      <div class="border border-black p-2 min-h-[48px]">
        <div class="font-bold mb-1">Prestasi / Ekstrakurikuler — Semester 1 (Ganjil):</div>
        <div class="whitespace-pre-line">${p1}</div>
      </div>
      <div class="border border-black p-2 min-h-[48px]">
        <div class="font-bold mb-1">Prestasi / Ekstrakurikuler — Semester 2 (Genap):</div>
        <div class="whitespace-pre-line">${p2}</div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-8 mt-6 text-xs">
      <div></div>
      <div class="text-center">
        <div>${cfg.kotaSurat}, ${tglCetak}</div>
        <div class="mt-1">Kepala ${cfg.schoolName}</div>
        <div class="h-16"></div>
        <div class="font-bold underline">${cfg.kepalaSekolah}</div>
        <div>${cfg.nipKepsek}</div>
      </div>
    </div>
    <div class="page-footer-print">Hal 2/2 &middot; ${d.nama || ""} &middot; ${watermark}</div>
  </article>`;
}

// Halaman Detail Buku Induk
async function initDetailPage() {
  const session = getSession(); if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions"); if (navActions) navActions.style.display = "flex";
  const params = new URLSearchParams(window.location.search);
  const nisn = params.get("nisn"); const angkatan = params.get("angkatan") || "2026";
  if (!nisn) return;
  try {
    await loadSchoolProfile();
    const [resDetail, resNilai] = await Promise.all([
      jsonpRequest({ action: "detail", pin: session.pin, nisn, angkatan }),
      jsonpRequest({ action: "get_nilai", pin: session.pin, nisn })
    ]);
    if (resDetail && resDetail.ok && resDetail.data) {
      document.getElementById("detail-container").innerHTML = renderBukuIndukHTML(resDetail.data, (resNilai && resNilai.ok && resNilai.data) || {});
    } else showToast((resDetail && resDetail.message) || "Data siswa tidak ditemukan.", "error");
  } catch (err) { showToast(err.message, "error"); }
}

// Halaman Cetak Massal (with Status Filter v2.7)
async function initBatchPage() {
  const session = getSession(); if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions"); if (navActions) navActions.style.display = "flex";
  const params = new URLSearchParams(window.location.search);
  const angkatan = params.get("angkatan") || "2026";
  const statusFilter = document.getElementById("batch-status-filter")?.value || "";
  const lbl = document.getElementById("batch-angkatan"); if (lbl) lbl.textContent = angkatan;
  const container = document.getElementById("batch-container");
  try {
    await loadSchoolProfile();
    const [resList, resAllNilai] = await Promise.all([
      jsonpRequest({ action: "list", pin: session.pin, angkatan }),
      jsonpRequest({ action: "list_nilai", pin: session.pin })
    ]);
    let list = (resList && resList.ok && resList.data) || [];
    if (statusFilter) list = list.filter(s => (s.status || "Aktif") === statusFilter);
    const nilaiMap = (resAllNilai && resAllNilai.ok && resAllNilai.data) || {};
    if (!list.length) { container.innerHTML = '<div class="bg-white p-8 rounded-xl text-center text-slate-500">Belum ada data siswa pada filter ini.</div>'; return; }
    container.innerHTML = list.map(s => renderBukuIndukHTML(s, nilaiMap[String(s.nisn)] || {})).join("");
  } catch (err) { showToast(err.message, "error"); }
}

// Halaman Buku Klaper (with Status Filter & Watermark v2.7)
async function initKlaperPage() {
  const session = getSession(); if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions"); if (navActions) navActions.style.display = "flex";
  const params = new URLSearchParams(window.location.search);
  const angkatan = params.get("angkatan") || "2026";
  const statusFilter = document.getElementById("klaper-status-filter")?.value || "";
  const lbl = document.getElementById("klaper-angkatan"); if (lbl) lbl.textContent = angkatan + (statusFilter ? ` (${statusFilter})` : "");
  try {
    await loadSchoolProfile();
    const cfg = getEffectiveSchoolConfig();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const logoLeftEl = document.getElementById("klaper-logo-left"); const logoRightEl = document.getElementById("klaper-logo-right");
    if (logoLeftEl && cfg.logoYayasan) logoLeftEl.innerHTML = `<img src="${cfg.logoYayasan}" alt="Logo Yayasan" class="kop-logo">`;
    if (logoRightEl && cfg.logoSekolah) logoRightEl.innerHTML = `<img src="${cfg.logoSekolah}" alt="Logo Sekolah" class="kop-logo">`;
    set("klaper-foundation", cfg.foundation); set("klaper-school-name", cfg.schoolName);
    set("klaper-address", `${cfg.address} · NPSN: ${cfg.npsn}`);
    set("klaper-tgl", `${cfg.kotaSurat}, ${formatTanggalIndo(new Date())}`);
    set("klaper-kepsek-label", `Kepala ${cfg.schoolName}`); set("klaper-kepsek-name", cfg.kepalaSekolah);
    set("klaper-kepsek-nip", cfg.nipKepsek); set("klaper-footer", getPrintWatermarkText());

    const res = await jsonpRequest({ action: "list", pin: session.pin, angkatan });
    if (res && res.ok) {
      let list = res.data || [];
      if (statusFilter) list = list.filter(s => (s.status || "Aktif") === statusFilter);
      const sorted = list.sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id"));
      const tbody = document.getElementById("klaper-tbody");
      if (!sorted.length) { tbody.innerHTML = '<tr><td colspan="9" class="border px-2 py-6 text-center">Belum ada data siswa pada filter ini.</td></tr>'; return; }
      tbody.innerHTML = sorted.map((s, idx) => `
        <tr>
          <td class="border border-black px-1.5 py-1 text-center">${idx + 1}</td>
          <td class="border border-black px-1.5 py-1 font-medium">${s.nama || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.jk || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.nis || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.nisn || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.tgl_masuk || s.angkatan || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.tgl_keluar || "-"}</td>
          <td class="border border-black px-1.5 py-1 text-center">${s.status || "Aktif"}</td>
          <td class="border border-black px-1.5 py-1 text-left">${s.catatan_mutasi || ""}</td>
        </tr>
      `).join("");
    }
  } catch (err) { showToast(err.message, "error"); }
}

// Halaman Rekap Leger Nilai 1 Kelas (NEW v2.7)
async function loadLeger() {
  const session = getSession(); if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions"); if (navActions) navActions.style.display = "flex";
  const params = new URLSearchParams(window.location.search);
  const angkatan = params.get("angkatan") || "2026";
  const kelas = document.getElementById("leger-kelas")?.value || "1";
  const sem = document.getElementById("leger-semester")?.value || "s1";
  const statusFilter = document.getElementById("leger-status")?.value || "";
  const semLabel = sem === "s2" ? "Semester 2 (Genap)" : "Semester 1 (Ganjil)";

  try {
    await loadSchoolProfile();
    const cfg = getEffectiveSchoolConfig();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const logoLeftEl = document.getElementById("leger-logo-left"); const logoRightEl = document.getElementById("leger-logo-right");
    if (logoLeftEl && cfg.logoYayasan) logoLeftEl.innerHTML = `<img src="${cfg.logoYayasan}" alt="Logo Yayasan" class="w-12 h-12 object-contain">`;
    if (logoRightEl && cfg.logoSekolah) logoRightEl.innerHTML = `<img src="${cfg.logoSekolah}" alt="Logo Sekolah" class="w-12 h-12 object-contain">`;
    set("leger-foundation", cfg.foundation); set("leger-school-name", cfg.schoolName);
    set("leger-address", `${cfg.address} · NPSN: ${cfg.npsn}`);
    set("leger-title", `LEGER NILAI — ANGKATAN ${angkatan} — KELAS ${kelas} — ${semLabel.toUpperCase()}`);
    set("leger-tgl", `${cfg.kotaSurat}, ${formatTanggalIndo(new Date())}`);
    set("leger-kepsek-label", `Kepala ${cfg.schoolName}`); set("leger-kepsek-name", cfg.kepalaSekolah);
    set("leger-kepsek-nip", cfg.nipKepsek); set("leger-footer", getPrintWatermarkText());

    const [resList, resAllNilai] = await Promise.all([
      jsonpRequest({ action: "list", pin: session.pin, angkatan }),
      jsonpRequest({ action: "list_nilai", pin: session.pin })
    ]);
    let list = (resList && resList.ok && resList.data) || [];
    if (statusFilter) list = list.filter(s => (s.status || "Aktif") === statusFilter);
    list = list.sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id"));
    const nilaiMap = (resAllNilai && resAllNilai.ok && resAllNilai.data) || {};

    const thead = document.getElementById("leger-thead");
    const tbody = document.getElementById("leger-tbody");
    thead.innerHTML = `
      <tr>
        <th class="border border-black px-1.5 py-1.5 w-7">No</th>
        <th class="border border-black px-1.5 py-1.5 text-left min-w-[140px]">Nama Siswa</th>
        <th class="border border-black px-1 py-1.5 w-16">NISN</th>
        ${MAPEL_LIST.map(m => `<th class="border border-black px-1 py-1 text-center uppercase" title="${m.label}">${m.key}</th>`).join("")}
        <th class="border border-black px-1 py-1 text-center">Jml</th>
        <th class="border border-black px-1 py-1 text-center">Rata</th>
        <th class="border border-black px-1 py-1 text-center">S</th>
        <th class="border border-black px-1 py-1 text-center">I</th>
        <th class="border border-black px-1 py-1 text-center">A</th>
      </tr>
    `;

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${MAPEL_LIST.length + 8}" class="border border-black px-2 py-6 text-center">Belum ada data siswa pada filter ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((s, idx) => {
      const nObj = normalizeNilaiSemester(nilaiMap[String(s.nisn)] || {})[sem] || {};
      let total = 0, count = 0;
      const mapelCells = MAPEL_LIST.map(m => {
        const val = (nObj[m.key] && nObj[m.key][kelas] !== undefined) ? String(nObj[m.key][kelas]).trim() : "";
        const num = parseFloat(val);
        if (!isNaN(num) && val !== "") { total += num; count++; }
        return `<td class="border border-black px-1 py-1 text-center">${val}</td>`;
      }).join("");
      const avg = count > 0 ? (total / count).toFixed(1) : "";
      const abs = nObj._kehadiran || {};
      const sakit = (abs.sakit && abs.sakit[kelas]) || "";
      const izin = (abs.izin && abs.izin[kelas]) || "";
      const alpa = (abs.alpa && abs.alpa[kelas]) || "";
      return `
        <tr>
          <td class="border border-black px-1 py-1 text-center">${idx + 1}</td>
          <td class="border border-black px-1.5 py-1 font-medium text-left">${s.nama || "-"}</td>
          <td class="border border-black px-1 py-1 text-center">${s.nisn || "-"}</td>
          ${mapelCells}
          <td class="border border-black px-1 py-1 text-center font-semibold">${count > 0 ? total : ""}</td>
          <td class="border border-black px-1 py-1 text-center font-semibold">${avg}</td>
          <td class="border border-black px-1 py-1 text-center">${sakit}</td>
          <td class="border border-black px-1 py-1 text-center">${izin}</td>
          <td class="border border-black px-1 py-1 text-center">${alpa}</td>
        </tr>
      `;
    }).join("");
  } catch (err) { showToast(err.message, "error"); }
}

// Halaman Log Aktivitas
async function initLogPage() {
  const session = getSession(); if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions"); if (navActions) navActions.style.display = "flex";
  const tbody = document.getElementById("log-tbody");
  try {
    const res = await jsonpRequest({ action: "logs", pin: session.pin });
    if (res && res.ok) {
      const rows = (res.data || []).reverse();
      if (!rows.length) { tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">Belum ada riwayat aktivitas.</td></tr>'; return; }
      tbody.innerHTML = rows.map(r => `
        <tr class="border-b border-slate-100 hover:bg-slate-50 text-xs">
          <td class="px-4 py-2.5 text-slate-600 whitespace-nowrap">${r.waktu || "-"}</td>
          <td class="px-4 py-2.5 font-medium">${r.role || "-"}</td>
          <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded bg-slate-100 font-semibold">${r.aksi || "-"}</span></td>
          <td class="px-4 py-2.5 text-slate-600">${r.nisn || "-"}</td>
          <td class="px-4 py-2.5 text-slate-700">${r.keterangan || "-"}</td>
        </tr>
      `).join("");
    }
  } catch (err) { showToast(err.message, "error"); }
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("login-view")) initDashboard();
  if (document.getElementById("detail-container")) initDetailPage();
  if (document.getElementById("batch-container")) initBatchPage();
  if (document.getElementById("klaper-container")) initKlaperPage();
  if (document.getElementById("leger-container")) loadLeger();
  if (document.getElementById("log-container")) initLogPage();
});
