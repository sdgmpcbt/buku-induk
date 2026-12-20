/**
 * Buku Induk Siswa SD Global Mandiri Patrol — Frontend Controller v2.0
 * Fitur: Server-side PIN Auth, Edit/Mutasi Siswa, Impor Massal CSV, Cetak Buku Klaper A-Z.
 */

const SESSION_KEY = "bi_gmp_session";
let idleTimer = null;
let allStudents = [];
let parsedImportRows = [];

function showToast(msg, type = "info") {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white " +
    (type === "error" ? "bg-rose-600" : type === "success" ? "bg-emerald-600" : "bg-slate-800");
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 4000);
}

function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setSession(data) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  resetIdleTimer();
}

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
  if (s.length <= visibleStart) return s;
  return s.slice(0, visibleStart) + "*".repeat(s.length - visibleStart);
}

function jsonpRequest(params) {
  return new Promise((resolve, reject) => {
    const cbName = "cb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const script = document.createElement("script");
    const url = new URL(window.APP_CONFIG.apiUrl);
    Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
    url.searchParams.set("callback", cbName);

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Waktu koneksi ke server habis (timeout)."));
    }, 15000);

    function cleanup() {
      clearTimeout(timer);
      delete window[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
    }

    window[cbName] = (res) => {
      cleanup();
      resolve(res);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("Gagal terhubung ke server Google Apps Script."));
    };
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

  if (!pinInput) {
    errEl.textContent = "Masukkan PIN akses terlebih dahulu.";
    errEl.classList.remove("hidden");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Memverifikasi...";

  try {
    const res = await jsonpRequest({ action: "auth", pin: pinInput });
    if (res && res.ok) {
      setSession({ token: res.token, role: res.role, pin: pinInput, loginAt: Date.now() });
      showToast("Login berhasil sebagai " + res.role, "success");
      initDashboard();
    } else {
      errEl.textContent = res.message || "PIN tidak valid.";
      errEl.classList.remove("hidden");
    }
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Masuk ke Sistem";
  }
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
  const btnAdd = document.getElementById("btn-add-student");
  const btnImport = document.getElementById("btn-import-csv");
  if (btnAdd) btnAdd.style.display = isAdmin ? "inline-flex" : "none";
  if (btnImport) btnImport.style.display = isAdmin ? "inline-flex" : "none";

  await loadStudents();
}

async function loadStudents() {
  const session = getSession();
  const statusEl = document.getElementById("loading-status");
  const angkatanFilter = document.getElementById("filter-angkatan")?.value || "2026";
  if (statusEl) statusEl.classList.remove("hidden");

  try {
    const res = await jsonpRequest({ action: "list", pin: session.pin, angkatan: angkatanFilter });
    if (res && res.ok) {
      allStudents = res.data || [];
      renderStudentTable(allStudents);
      updateStats(allStudents);
    } else {
      showToast(res.message || "Gagal memuat data.", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    if (statusEl) statusEl.classList.add("hidden");
  }
}

function updateStats(list) {
  const total = list.length;
  const aktif = list.filter(s => (s.status || "Aktif") === "Aktif").length;
  const l = list.filter(s => s.jk === "L").length;
  const p = list.filter(s => s.jk === "P").length;

  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("stat-total", total);
  set("stat-aktif", aktif);
  set("stat-l", l);
  set("stat-p", p);
}

function filterStudents() {
  const q = (document.getElementById("search-input")?.value || "").toLowerCase();
  const st = document.getElementById("filter-status")?.value || "";
  const filtered = allStudents.filter(s => {
    const matchQ = !q || (s.nama || "").toLowerCase().includes(q) || String(s.nisn || "").includes(q) || String(s.nis || "").includes(q);
    const matchSt = !st || (s.status || "Aktif") === st;
    return matchQ && matchSt;
  });
  renderStudentTable(filtered);
}

function openKlaperPage() {
  const angkatan = document.getElementById("filter-angkatan")?.value || "2026";
  window.location.href = "klaper.html?angkatan=" + encodeURIComponent(angkatan);
}

function renderStudentTable(list) {
  const tbody = document.getElementById("student-tbody");
  if (!tbody) return;
  const session = getSession();
  const isAdmin = session && session.role === "ADMIN";

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-8 text-center text-slate-500">Belum ada data siswa pada filter ini.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map((s, idx) => `
    <tr class="hover:bg-slate-50 border-b border-slate-100">
      <td class="px-4 py-3 text-sm text-slate-500">${s.no_urut || idx + 1}</td>
      <td class="px-4 py-3 text-sm font-medium text-slate-900">
        <div>${s.nama || "-"}</div>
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
        ${isAdmin ? `<button onclick="openEditModal('${String(s.nisn).replace(/'/g, "")}')" class="text-amber-700 hover:text-amber-900 font-medium text-xs bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg transition">Edit</button>` : ""}
        <a href="detail.html?nisn=${encodeURIComponent(s.nisn)}&angkatan=${encodeURIComponent(s.angkatan || document.getElementById('filter-angkatan')?.value || '2026')}"
           class="text-indigo-700 hover:text-indigo-900 font-medium text-xs bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition">
          Buka / Cetak
        </a>
      </td>
    </tr>
  `).join("");
}

// Modal Tambah Siswa
function openAddModal() { document.getElementById("modal-add").classList.remove("hidden"); }
function closeAddModal() { document.getElementById("modal-add").classList.add("hidden"); }

async function handleSaveStudent(e) {
  e.preventDefault();
  const session = getSession();
  const form = e.target;
  const nisn = form.nisn.value.trim();
  const nik = form.nik.value.trim();

  if (!/^\d{10}$/.test(nisn)) return showToast("NISN wajib 10 digit angka (standar Dapodik).", "error");
  if (!/^\d{16}$/.test(nik)) return showToast("NIK wajib 16 digit angka (standar Dapodik).", "error");

  const payload = {
    action: "save",
    pin: session.pin,
    angkatan: form.angkatan.value.trim(),
    nis: form.nis.value.trim(),
    nisn, nik,
    nama: form.nama.value.trim(),
    jk: form.jk.value,
    tempat_lahir: form.tempat_lahir.value.trim(),
    tanggal_lahir: form.tanggal_lahir.value,
    agama: form.agama.value,
    alamat: form.alamat.value.trim(),
    nama_ayah: form.nama_ayah.value.trim(),
    nama_ibu: form.nama_ibu.value.trim(),
    telepon: form.telepon.value.trim(),
    asal_sekolah: form.asal_sekolah?.value.trim() || "",
    status: "Aktif"
  };

  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      showToast("Data siswa berhasil disimpan!", "success");
      form.reset();
      closeAddModal();
      loadStudents();
    } else {
      showToast(data.message || "Gagal menyimpan data.", "error");
    }
  } catch (err) {
    showToast("Error koneksi saat menyimpan: " + err.message, "error");
  }
}

// Modal Edit & Mutasi Siswa
function openEditModal(nisn) {
  const s = allStudents.find(item => String(item.nisn) === String(nisn));
  if (!s) return showToast("Data siswa tidak ditemukan.", "error");

  const form = document.getElementById("form-edit-student");
  form.angkatan.value = s.angkatan || document.getElementById("filter-angkatan")?.value || "2026";
  form.nisn_lama.value = s.nisn || "";
  form.nis.value = s.nis || "";
  form.nisn.value = s.nisn || "";
  form.nik.value = s.nik || "";
  form.nama.value = s.nama || "";
  form.jk.value = s.jk || "L";
  form.agama.value = s.agama || "Islam";
  form.tempat_lahir.value = s.tempat_lahir || "";
  form.tanggal_lahir.value = s.tanggal_lahir || "";
  form.alamat.value = s.alamat || "";
  form.nama_ayah.value = s.nama_ayah || "";
  form.nama_ibu.value = s.nama_ibu || "";
  form.telepon.value = s.telepon || "";
  form.asal_sekolah.value = s.asal_sekolah || "";
  form.status.value = s.status || "Aktif";
  form.catatan_mutasi.value = s.catatan_mutasi || "";

  document.getElementById("modal-edit").classList.remove("hidden");
}
function closeEditModal() { document.getElementById("modal-edit").classList.add("hidden"); }

async function handleUpdateStudent(e) {
  e.preventDefault();
  const session = getSession();
  const form = e.target;
  const nisn = form.nisn.value.trim();
  const nik = form.nik.value.trim();

  if (!/^\d{10}$/.test(nisn)) return showToast("NISN wajib 10 digit angka.", "error");
  if (!/^\d{16}$/.test(nik)) return showToast("NIK wajib 16 digit angka.", "error");

  const payload = {
    action: "update",
    pin: session.pin,
    angkatan: form.angkatan.value.trim(),
    nisn_lama: form.nisn_lama.value.trim(),
    nis: form.nis.value.trim(),
    nisn, nik,
    nama: form.nama.value.trim(),
    jk: form.jk.value,
    agama: form.agama.value,
    tempat_lahir: form.tempat_lahir.value.trim(),
    tanggal_lahir: form.tanggal_lahir.value,
    alamat: form.alamat.value.trim(),
    nama_ayah: form.nama_ayah.value.trim(),
    nama_ibu: form.nama_ibu.value.trim(),
    telepon: form.telepon.value.trim(),
    asal_sekolah: form.asal_sekolah.value.trim(),
    status: form.status.value,
    catatan_mutasi: form.catatan_mutasi.value.trim()
  };

  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      showToast("Perubahan data siswa berhasil disimpan!", "success");
      closeEditModal();
      loadStudents();
    } else {
      showToast(data.message || "Gagal memperbarui data.", "error");
    }
  } catch (err) {
    showToast("Error koneksi saat memperbarui: " + err.message, "error");
  }
}

// Modal Impor Massal CSV
function openImportModal() {
  parsedImportRows = [];
  const fileEl = document.getElementById("csv-file-input");
  if (fileEl) fileEl.value = "";
  const preview = document.getElementById("csv-preview");
  if (preview) preview.textContent = "Pilih file CSV untuk melihat pratinjau jumlah baris.";
  document.getElementById("btn-confirm-import").disabled = true;
  document.getElementById("modal-import").classList.remove("hidden");
}
function closeImportModal() { document.getElementById("modal-import").classList.add("hidden"); }

function downloadCSVTemplate() {
  const headers = ["angkatan","nis","nisn","nik","nama","jk","tempat_lahir","tanggal_lahir","agama","alamat","nama_ayah","nama_ibu","telepon","asal_sekolah","status"];
  const sample = ["2026","26001","0012345678","3212080101190001","CONTOH NAMA SISWA","L","Indramayu","2019-01-15","Islam","Jl. Raya Patrol","NAMA AYAH","NAMA IBU","081234567890","TK Global Mandiri","Aktif"];
  const csv = headers.join(",") + "\n" + sample.map(v => '"' + v + '"').join(",");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Template_Impor_Buku_Induk_SD_GMP.csv";
  link.click();
}

function parseCSVLine(line) {
  const res = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      res.push(cur.trim()); cur = "";
    } else {
      cur += ch;
    }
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
    if (lines.length < 2) {
      preview.textContent = "File CSV kosong atau tidak memiliki baris data.";
      btn.disabled = true;
      return;
    }
    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase());
    parsedImportRows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCSVLine(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = cols[idx] || ""; });
      if (obj.nisn && obj.nama) parsedImportRows.push(obj);
    }
    preview.textContent = `Ditemukan ${parsedImportRows.length} baris data siap diimpor ke Angkatan ${document.getElementById("filter-angkatan")?.value || "2026"}.`;
    btn.disabled = parsedImportRows.length === 0;
  };
  reader.readAsText(file, "UTF-8");
}

async function handleConfirmImport() {
  const session = getSession();
  const angkatanDefault = document.getElementById("filter-angkatan")?.value || "2026";
  const btn = document.getElementById("btn-confirm-import");
  if (!parsedImportRows.length) return;

  btn.disabled = true;
  btn.textContent = "Mengimpor...";

  try {
    const res = await fetch(window.APP_CONFIG.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "import",
        pin: session.pin,
        angkatan: angkatanDefault,
        rows: parsedImportRows
      })
    });
    const data = await res.json();
    if (data.ok) {
      showToast(data.message, "success");
      closeImportModal();
      loadStudents();
    } else {
      showToast(data.message || "Gagal mengimpor CSV.", "error");
    }
  } catch (err) {
    showToast("Error saat impor CSV: " + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Mulai Impor Data";
  }
}

function exportCSV() {
  if (!allStudents.length) return showToast("Tidak ada data untuk diekspor.", "error");
  const headers = ["no_urut","angkatan","nis","nisn","nik","nama","jk","tempat_lahir","tanggal_lahir","agama","alamat","nama_ayah","nama_ibu","telepon","asal_sekolah","catatan_mutasi","status"];
  const rows = [headers.join(",")];
  allStudents.forEach(s => {
    rows.push(headers.map(h => '"' + String(s[h] || "").replace(/"/g, '""') + '"').join(","));
  });
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Buku_Induk_SD_Global_Mandiri_Patrol.csv";
  link.click();
}

// Halaman Detail Buku Induk
async function initDetailPage() {
  const session = getSession();
  if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions");
  if (navActions) navActions.style.display = "flex";

  const params = new URLSearchParams(window.location.search);
  const nisn = params.get("nisn");
  const angkatan = params.get("angkatan") || "2026";
  if (!nisn) return;

  try {
    const res = await jsonpRequest({ action: "detail", pin: session.pin, nisn, angkatan });
    if (res && res.ok && res.data) {
      const d = res.data;
      document.querySelectorAll("[data-field]").forEach(el => {
        el.textContent = d[el.getAttribute("data-field")] || "-";
      });
    } else {
      showToast(res.message || "Data siswa tidak ditemukan.", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

// Halaman Buku Klaper (Urut Abjad A-Z)
async function initKlaperPage() {
  const session = getSession();
  if (!session) return window.location.href = "index.html";
  const navActions = document.getElementById("nav-actions");
  if (navActions) navActions.style.display = "flex";

  const params = new URLSearchParams(window.location.search);
  const angkatan = params.get("angkatan") || "2026";
  const lbl = document.getElementById("klaper-angkatan");
  if (lbl) lbl.textContent = angkatan;

  try {
    const res = await jsonpRequest({ action: "list", pin: session.pin, angkatan });
    if (res && res.ok) {
      const sorted = (res.data || []).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id"));
      const tbody = document.getElementById("klaper-tbody");
      if (!sorted.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="border px-2 py-6 text-center">Belum ada data siswa pada angkatan ini.</td></tr>';
        return;
      }
      tbody.innerHTML = sorted.map((s, idx) => `
        <tr>
          <td class="border px-2 py-1 text-center">${idx + 1}</td>
          <td class="border px-2 py-1 font-medium">${s.nama || "-"}</td>
          <td class="border px-2 py-1 text-center">${s.jk || "-"}</td>
          <td class="border px-2 py-1 text-center">${s.nis || "-"}</td>
          <td class="border px-2 py-1 text-center">${s.nisn || "-"}</td>
          <td class="border px-2 py-1 text-center">${s.angkatan || angkatan}</td>
          <td class="border px-2 py-1 text-center">${s.status || "Aktif"}</td>
        </tr>
      `).join("");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("login-view")) initDashboard();
  if (document.getElementById("detail-container")) initDetailPage();
  if (document.getElementById("klaper-container")) initKlaperPage();
});
