/**
 * Buku Induk Siswa SD Global Mandiri Patrol — Frontend Controller
 * Keamanan: Validasi PIN 100% server-side (Google Apps Script), sessionStorage, Idle Auto-Lock 15 menit.
 */

const SESSION_KEY = "bi_gmp_session";
let idleTimer = null;
let allStudents = [];

function showToast(msg, type = "info") {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white " +
    (type === "error" ? "bg-rose-600" : type === "success" ? "bg-emerald-600" : "bg-slate-800");
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3500);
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

// Masking Data Sensitif (UU PDP)
function maskNumber(val, visibleStart = 6) {
  if (!val) return "-";
  const s = String(val);
  if (s.length <= visibleStart) return s;
  return s.slice(0, visibleStart) + "*".repeat(s.length - visibleStart);
}

// Helper JSONP untuk bypass CORS pada Google Apps Script GET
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

// Login Form Handler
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

  // Sembunyikan tombol tambah jika Read-Only
  const btnAdd = document.getElementById("btn-add-student");
  if (btnAdd) btnAdd.style.display = session.role === "ADMIN" ? "inline-flex" : "none";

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

function renderStudentTable(list) {
  const tbody = document.getElementById("student-tbody");
  if (!tbody) return;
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
      <td class="px-4 py-3 text-right text-sm">
        <a href="detail.html?nisn=${encodeURIComponent(s.nisn)}&angkatan=${encodeURIComponent(s.angkatan || document.getElementById('filter-angkatan')?.value || '2026')}"
           class="text-indigo-700 hover:text-indigo-900 font-medium text-xs bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition">
          Buka / Cetak
        </a>
      </td>
    </tr>
  `).join("");
}

function openAddModal() {
  document.getElementById("modal-add").classList.remove("hidden");
}
function closeAddModal() {
  document.getElementById("modal-add").classList.add("hidden");
}

async function handleSaveStudent(e) {
  e.preventDefault();
  const session = getSession();
  const form = e.target;
  const nisn = form.nisn.value.trim();
  const nik = form.nik.value.trim();

  if (!/^\d{10}$/.test(nisn)) {
    showToast("NISN wajib 10 digit angka (standar Dapodik).", "error");
    return;
  }
  if (!/^\d{16}$/.test(nik)) {
    showToast("NIK wajib 16 digit angka (standar Dapodik).", "error");
    return;
  }

  const payload = {
    action: "save",
    pin: session.pin,
    angkatan: form.angkatan.value.trim(),
    nis: form.nis.value.trim(),
    nisn: nisn,
    nik: nik,
    nama: form.nama.value.trim(),
    jk: form.jk.value,
    tempat_lahir: form.tempat_lahir.value.trim(),
    tanggal_lahir: form.tanggal_lahir.value,
    agama: form.agama.value,
    alamat: form.alamat.value.trim(),
    nama_ayah: form.nama_ayah.value.trim(),
    nama_ibu: form.nama_ibu.value.trim(),
    telepon: form.telepon.value.trim(),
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

function exportCSV() {
  if (!allStudents.length) {
    showToast("Tidak ada data untuk diekspor.", "error");
    return;
  }
  const headers = ["no_urut", "nis", "nisn", "nik", "nama", "jk", "tempat_lahir", "tanggal_lahir", "agama", "alamat", "nama_ayah", "nama_ibu", "telepon", "status"];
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
  if (!session) {
    window.location.href = "index.html";
    return;
  }
  const navActions = document.getElementById("nav-actions");
  if (navActions) navActions.style.display = "flex";

  const params = new URLSearchParams(window.location.search);
  const nisn = params.get("nisn");
  const angkatan = params.get("angkatan") || "2026";
  if (!nisn) return;

  try {
    const res = await jsonpRequest({ action: "detail", pin: session.pin, nisn: nisn, angkatan: angkatan });
    if (res && res.ok && res.data) {
      const d = res.data;
      document.querySelectorAll("[data-field]").forEach(el => {
        const key = el.getAttribute("data-field");
        el.textContent = d[key] || "-";
      });
    } else {
      showToast(res.message || "Data siswa tidak ditemukan.", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("login-view")) initDashboard();
  if (document.getElementById("detail-container")) initDetailPage();
});
