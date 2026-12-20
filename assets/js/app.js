// =========================================================================
// assets/js/app.js — Buku Induk SD Global Mandiri Patrol (v2.3)
// Fitur: MAPEL_LIST Dinamis (Tambah / Edit / Hapus langsung dari Dashboard)
// =========================================================================

const APP_VERSION = '2.3';

// Pastikan API_URL sudah sesuai dengan URL Web App Google Apps Script Anda
const API_URL = window.API_URL || localStorage.getItem('buku_induk_api_url') || '';

// Daftar default (dipakai jika tab PENGATURAN di Google Sheets masih kosong)
let MAPEL_LIST = [
  { key: "pabp", label: "Pendidikan Agama & Budi Pekerti" },
  { key: "pp", label: "Pendidikan Pancasila" },
  { key: "bind", label: "Bahasa Indonesia" },
  { key: "mtk", label: "Matematika" },
  { key: "ipas", label: "IPAS (Ilmu Pengetahuan Alam & Sosial)" },
  { key: "bing", label: "Bahasa Inggris" },
  { key: "pjok", label: "PJOK" },
  { key: "seni", label: "Seni dan Budaya" }
];

// Terapkan mapel dari objek pengaturan Google Sheets
function applyMapelFromSettings(settingsObj) {
  if (!settingsObj || !settingsObj.mapel_list) return;
  try {
    const parsed = typeof settingsObj.mapel_list === 'string'
      ? JSON.parse(settingsObj.mapel_list)
      : settingsObj.mapel_list;
    if (Array.isArray(parsed) && parsed.length > 0) {
      MAPEL_LIST = parsed;
    }
  } catch (e) {
    console.warn(`[v${APP_VERSION}] Gagal membaca mapel_list dari Sheets, memakai default.`, e);
  }
}

// Render tabel Kelola Mapel di Dashboard / Tab Pengaturan
function renderMapelManager(tbodyId = 'mapel-manager-tbody') {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;

  if (MAPEL_LIST.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:#64748b;padding:12px;">Belum ada mata pelajaran.</td></tr>`;
    return;
  }

  tbody.innerHTML = MAPEL_LIST.map((m, idx) => `
    <tr>
      <td style="padding:8px;border-bottom:1px solid #f1f5f9;">
        <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${m.key}</code>
      </td>
      <td style="padding:8px;border-bottom:1px solid #f1f5f9;">
        <input type="text"
               id="edit-mapel-label-${idx}"
               value="${String(m.label).replace(/"/g, '&quot;')}"
               style="width:100%;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;">
      </td>
      <td style="padding:8px;border-bottom:1px solid #f1f5f9;white-space:nowrap;">
        <button type="button" class="btn btn-sm btn-primary" onclick="updateMapelItem(${idx})" style="padding:6px 10px;border-radius:6px;border:none;background:#2563eb;color:#fff;cursor:pointer;margin-right:4px;">Simpan</button>
        <button type="button" class="btn btn-sm btn-danger" onclick="deleteMapelItem(${idx})" style="padding:6px 10px;border-radius:6px;border:none;background:#dc2626;color:#fff;cursor:pointer;">Hapus</button>
      </td>
    </tr>
  `).join('');
}

// Tambah Mapel Baru
async function addMapelItem() {
  const keyEl = document.getElementById('new-mapel-key');
  const labelEl = document.getElementById('new-mapel-label');
  const rawKey = (keyEl?.value || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const label = (labelEl?.value || '').trim();

  if (!rawKey || !label) {
    alert('Kode (key) dan Nama Mata Pelajaran wajib diisi!');
    return;
  }
  if (MAPEL_LIST.some(m => m.key === rawKey)) {
    alert(`Kode "${rawKey}" sudah dipakai. Gunakan kode lain!`);
    return;
  }

  MAPEL_LIST.push({ key: rawKey, label });
  if (keyEl) keyEl.value = '';
  if (labelEl) labelEl.value = '';
  await syncMapelToServer();
}

// Edit Nama Mapel
async function updateMapelItem(idx) {
  const input = document.getElementById(`edit-mapel-label-${idx}`);
  const newLabel = (input?.value || '').trim();
  if (!newLabel) {
    alert('Nama mata pelajaran tidak boleh kosong!');
    return;
  }
  MAPEL_LIST[idx].label = newLabel;
  await syncMapelToServer();
}

// Hapus Mapel
async function deleteMapelItem(idx) {
  const item = MAPEL_LIST[idx];
  if (!item) return;
  if (!confirm(`Hapus mapel "${item.label}" (${item.key})?\nData nilai lama siswa tetap aman.`)) return;
  MAPEL_LIST.splice(idx, 1);
  await syncMapelToServer();
}

// Sinkronisasi daftar mapel ke Google Sheets
async function syncMapelToServer() {
  renderMapelManager();
  if (!API_URL) {
    alert('API_URL belum diatur. Perubahan disimpan sementara di tampilan lokal.');
    return;
  }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'saveMapelList',
        version: APP_VERSION,
        mapel_list: MAPEL_LIST
      })
    });
    const json = await res.json();
    if (json.status === 'ok') {
      alert('Daftar mata pelajaran berhasil disimpan ke Google Sheets!');
      if (typeof renderFormNilai === 'function') renderFormNilai();
    } else {
      alert('Gagal menyimpan: ' + (json.message || 'Unknown error'));
    }
  } catch (err) {
    alert('Terjadi kesalahan koneksi saat menyimpan mapel.');
    console.error(err);
  }
}

// Muat pengaturan mapel saat halaman dibuka
async function loadMapelSettingsOnInit() {
  if (!API_URL) {
    renderMapelManager();
    return;
  }
  try {
    const res = await fetch(`${API_URL}?action=getPengaturan`);
    const json = await res.json();
    if (json.status === 'ok' && json.data) {
      applyMapelFromSettings(json.data);
    }
  } catch (e) {
    console.warn(`[v${APP_VERSION}] Tidak dapat memuat pengaturan mapel, memakai default.`, e);
  } finally {
    renderMapelManager();
    if (typeof renderFormNilai === 'function') renderFormNilai();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadMapelSettingsOnInit();
});
