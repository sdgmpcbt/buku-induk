/**
 * Backend Google Apps Script v2.7 — Buku Induk Siswa SD Global Mandiri Patrol
 * Penyempurnaan v2.7:
 * - Mengembalikan skipped_details[] pada impor siswa CSV dan impor nilai CSV
 * - Aksi change_pin untuk mengubah PIN_ADMIN / PIN_VIEWER langsung dari Dashboard
 */

const SHEET_SETTINGS = "PENGATURAN";
const SHEET_LOG = "LOG_AKTIVITAS";
const SHEET_NILAI = "NILAI_RAPOR";
const PHOTO_FOLDER_NAME = "FOTO_BUKU_INDUK_SD_GMP";
const HEADERS = [
  "no_urut", "angkatan", "nis", "nisn", "nik", "nama", "jk",
  "tempat_lahir", "tanggal_lahir", "agama", "alamat",
  "nama_ayah", "nama_ibu", "telepon", "asal_sekolah",
  "foto_url", "catatan_mutasi", "status", "updated_at", "extra_json"
];

const EXTRA_KEYS = [
  "anak_ke", "jml_saudara", "kewarganegaraan", "bahasa_rumah", "status_anak",
  "gol_darah", "tinggi_badan", "berat_badan", "riwayat_penyakit",
  "pend_ayah", "pekerjaan_ayah", "penghasilan_ayah",
  "pend_ibu", "pekerjaan_ibu", "penghasilan_ibu",
  "nama_wali", "pekerjaan_wali", "alamat_wali",
  "tgl_masuk", "diterima_kelas", "tgl_keluar"
];

const SCHOOL_SETTING_KEYS = [
  "nama_sekolah", "yayasan", "alamat_sekolah", "npsn",
  "kepala_sekolah", "nip_kepsek", "kota_surat",
  "logo_yayasan_url", "logo_sekolah_url", "mapel_list"
];

function extractExtraJson_(body) {
  const obj = {};
  EXTRA_KEYS.forEach(k => { if (body[k] !== undefined && body[k] !== "") obj[k] = String(body[k]).trim(); });
  return JSON.stringify(obj);
}

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let shSet = ss.getSheetByName(SHEET_SETTINGS);
  if (!shSet) {
    shSet = ss.insertSheet(SHEET_SETTINGS);
    shSet.appendRow(["KUNCI", "NILAI", "KETERANGAN"]);
    shSet.appendRow(["PIN_ADMIN", "GANTI_PIN_ADMIN_DISINI", "Hak akses penuh"]);
    shSet.appendRow(["PIN_VIEWER", "GANTI_PIN_VIEWER_DISINI", "Hak akses baca saja"]);
  }
  const existingKeys = new Set(shSet.getDataRange().getValues().slice(1).map(r => String(r[0]).trim()));
  SCHOOL_SETTING_KEYS.forEach(k => {
    if (!existingKeys.has(k)) shSet.appendRow([k, "", k === "mapel_list" ? "Daftar & urutan mata pelajaran (JSON)" : "Identitas sekolah"]);
  });
  let shLog = ss.getSheetByName(SHEET_LOG);
  if (!shLog) { shLog = ss.insertSheet(SHEET_LOG); shLog.appendRow(["WAKTU", "ROLE", "AKSI", "NISN", "KETERANGAN"]); }
  let shNilai = ss.getSheetByName(SHEET_NILAI);
  if (!shNilai) { shNilai = ss.insertSheet(SHEET_NILAI); shNilai.appendRow(["NISN", "NILAI_JSON", "UPDATED_AT"]); shNilai.setFrozenRows(1); }
  getOrCreateAngkatanSheet_("2026");
}

function installAutoBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "autoBackupWeekly") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("autoBackupWeekly").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
}

function autoBackupWeekly() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stamp = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd_HHmm");
  const copyName = "AUTO_BACKUP_BUKU_INDUK_SD_GMP_" + stamp;
  ss.copy(copyName);
  logActivity_("SYSTEM", "AUTO_BACKUP", "-", "Backup terjadwal mingguan: " + copyName);
}

function renumberNoUrut_(sh) {
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return;
  const nums = [];
  for (let i = 1; i < lastRow; i++) nums.push([i]);
  sh.getRange(2, 1, lastRow - 1, 1).setValues(nums);
}

function getOrCreatePhotoFolder_() {
  const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  const folder = DriveApp.createFolder(PHOTO_FOLDER_NAME);
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return folder;
}

function getOrCreateAngkatanSheet_(angkatan) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const name = "ANGKATAN_" + String(angkatan).replace(/[^0-9]/g, "");
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(HEADERS); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < HEADERS.length) { sh.getRange(1, HEADERS.length).setValue("extra_json"); }
  return sh;
}

function getOrCreateNilaiSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NILAI);
  if (!sh) { sh = ss.insertSheet(SHEET_NILAI); sh.appendRow(["NISN", "NILAI_JSON", "UPDATED_AT"]); sh.setFrozenRows(1); }
  return sh;
}

function getAllAngkatanNames_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const list = [];
  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (name.startsWith("ANGKATAN_")) { const y = name.replace("ANGKATAN_", ""); if (y) list.push(y); }
  });
  return list.sort((a, b) => b.localeCompare(a));
}

function verifyPin_(pin) {
  if (!pin) return null;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_SETTINGS);
  if (!sh) return null;
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0]).trim(); const val = String(rows[i][1]).trim();
    if (key === "PIN_ADMIN" && val && val !== "GANTI_PIN_ADMIN_DISINI" && pin === val) return "ADMIN";
    if (key === "PIN_VIEWER" && val && val !== "GANTI_PIN_VIEWER_DISINI" && pin === val) return "VIEWER";
  }
  return null;
}

function logActivity_(role, aksi, nisn, ket) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG);
  if (sh) sh.appendRow([new Date(), role, aksi, nisn, ket]);
}

function formatTanggal_(val) {
  if (!val) return "";
  if (val instanceof Date) return Utilities.formatDate(val, "Asia/Jakarta", "yyyy-MM-dd");
  return String(val);
}

function jsonResponse_(obj, callback) {
  const text = JSON.stringify(obj);
  if (callback) return ContentService.createTextOutput(callback + "(" + text + ")").setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function rowToObj_(row) {
  const obj = {};
  HEADERS.forEach((h, idx) => {
    if (h === "extra_json") return;
    obj[h] = (h === "tanggal_lahir" || h === "updated_at") ? formatTanggal_(row[idx]) : (row[idx] !== undefined ? row[idx] : "");
  });
  if (row[19]) {
    try { const extra = JSON.parse(String(row[19])); Object.keys(extra).forEach(k => { obj[k] = extra[k]; }); } catch (e) {}
  }
  return obj;
}

function doGet(e) {
  const p = e.parameter || {}; const action = p.action || ""; const callback = p.callback || "";
  const role = verifyPin_(p.pin);
  if (!role) return jsonResponse_({ ok: false, message: "PIN tidak valid atau belum dikonfigurasi." }, callback);

  if (action === "auth") { logActivity_(role, "LOGIN", "-", "Berhasil masuk ke sistem"); return jsonResponse_({ ok: true, role: role, token: Utilities.getUuid() }, callback); }
  if (action === "list_angkatan") return jsonResponse_({ ok: true, data: getAllAngkatanNames_() }, callback);

  if (action === "get_settings") {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SETTINGS); const out = {};
    if (sh) {
      const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        const key = String(rows[i][0]).trim();
        if (SCHOOL_SETTING_KEYS.includes(key)) out[key] = String(rows[i][1] || "").trim();
      }
    }
    return jsonResponse_({ ok: true, data: out }, callback);
  }

  if (action === "list") {
    const rows = getOrCreateAngkatanSheet_(p.angkatan || "2026").getDataRange().getValues();
    const data = []; for (let i = 1; i < rows.length; i++) data.push(rowToObj_(rows[i]));
    return jsonResponse_({ ok: true, data: data }, callback);
  }

  if (action === "list_all") {
    const ss = SpreadsheetApp.getActiveSpreadsheet(); const data = [];
    getAllAngkatanNames_().forEach(year => {
      const sh = ss.getSheetByName("ANGKATAN_" + year); if (!sh) return;
      const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) { const o = rowToObj_(rows[i]); if (!o.angkatan) o.angkatan = year; data.push(o); }
    });
    return jsonResponse_({ ok: true, data: data }, callback);
  }

  if (action === "detail") {
    const rows = getOrCreateAngkatanSheet_(p.angkatan || "2026").getDataRange().getValues();
    const target = String(p.nisn || "").trim();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][3]).trim() === target) return jsonResponse_({ ok: true, data: rowToObj_(rows[i]) }, callback);
    }
    return jsonResponse_({ ok: false, message: "Data siswa tidak ditemukan." }, callback);
  }

  if (action === "get_nilai") {
    const rows = getOrCreateNilaiSheet_().getDataRange().getValues();
    const target = String(p.nisn || "").trim();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === target) {
        try { return jsonResponse_({ ok: true, data: JSON.parse(rows[i][1] || "{}") }, callback); }
        catch (err) { return jsonResponse_({ ok: true, data: {} }, callback); }
      }
    }
    return jsonResponse_({ ok: true, data: {} }, callback);
  }

  if (action === "list_nilai") {
    const rows = getOrCreateNilaiSheet_().getDataRange().getValues(); const map = {};
    for (let i = 1; i < rows.length; i++) {
      const nisn = String(rows[i][0]).trim();
      try { map[nisn] = JSON.parse(rows[i][1] || "{}"); } catch (err) { map[nisn] = {}; }
    }
    return jsonResponse_({ ok: true, data: map }, callback);
  }

  if (action === "logs") {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG);
    if (!sh) return jsonResponse_({ ok: true, data: [] }, callback);
    const rows = sh.getDataRange().getValues(); const data = [];
    for (let i = Math.max(1, rows.length - 100); i < rows.length; i++) {
      data.push({
        waktu: rows[i][0] instanceof Date ? Utilities.formatDate(rows[i][0], "Asia/Jakarta", "yyyy-MM-dd HH:mm") : String(rows[i][0]),
        role: rows[i][1], aksi: rows[i][2], nisn: rows[i][3], keterangan: rows[i][4]
      });
    }
    return jsonResponse_({ ok: true, data: data }, callback);
  }

  return jsonResponse_({ ok: false, message: "Aksi tidak dikenali." }, callback);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse_({ ok: false, message: "Server sedang sibuk, silakan coba lagi." });

  try {
    const body = JSON.parse(e.postData.contents || "{}");
    const role = verifyPin_(body.pin);
    if (role !== "ADMIN") return jsonResponse_({ ok: false, message: "Akses ditolak. Hanya ADMIN yang dapat mengubah data." });

    if (body.action === "change_pin") {
      const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SETTINGS);
      const rows = sh.getDataRange().getValues();
      const mapRow = {};
      for (let i = 1; i < rows.length; i++) mapRow[String(rows[i][0]).trim()] = i + 1;
      if (body.new_pin_admin) {
        if (mapRow["PIN_ADMIN"]) sh.getRange(mapRow["PIN_ADMIN"], 2).setValue(String(body.new_pin_admin).trim());
        else sh.appendRow(["PIN_ADMIN", String(body.new_pin_admin).trim(), "Hak akses penuh"]);
      }
      if (body.new_pin_viewer) {
        if (mapRow["PIN_VIEWER"]) sh.getRange(mapRow["PIN_VIEWER"], 2).setValue(String(body.new_pin_viewer).trim());
        else sh.appendRow(["PIN_VIEWER", String(body.new_pin_viewer).trim(), "Hak akses baca saja"]);
      }
      logActivity_(role, "UBAH_PIN", "-", "Memperbarui PIN akses dari Dashboard");
      return jsonResponse_({ ok: true, message: "PIN akses berhasil diperbarui!" });
    }

    if (body.action === "import_nilai") {
      const list = body.rows || [];
      const kelas = String(body.kelas || "1").trim();
      const sem = body.semester === "s2" ? "s2" : "s1";
      const mapelKeys = Array.isArray(body.mapel_keys) ? body.mapel_keys : [];
      if (!list.length) return jsonResponse_({ ok: false, message: "Tidak ada baris data nilai untuk diimpor." });
      const sh = getOrCreateNilaiSheet_();
      const existingRows = sh.getDataRange().getValues();
      const rowIndexMap = {}; const dataMap = {};
      for (let i = 1; i < existingRows.length; i++) {
        const nisn = String(existingRows[i][0]).trim();
        rowIndexMap[nisn] = i + 1;
        try { dataMap[nisn] = JSON.parse(existingRows[i][1] || "{}"); } catch (err) { dataMap[nisn] = {}; }
      }
      let updated = 0; const skippedDetails = []; const now = new Date();
      list.forEach((item, idx) => {
        const nisn = String(item.nisn || "").trim();
        const nama = String(item.nama || "(Tanpa Nama)").trim();
        if (!nisn) { skippedDetails.push(`Baris ${idx + 2} (${nama}): NISN kosong`); return; }
        if (!/^\d{10}$/.test(nisn)) { skippedDetails.push(`Baris ${idx + 2} (${nama}): NISN '${nisn}' bukan 10 digit angka`); return; }
        let cur = dataMap[nisn] || {};
        if (!cur.s1 && !cur.s2) cur = { s1: cur, s2: {}, _kenaikan: {} };
        if (!cur[sem]) cur[sem] = {};
        mapelKeys.forEach(k => {
          if (item[k] !== undefined && String(item[k]).trim() !== "") {
            if (!cur[sem][k]) cur[sem][k] = {};
            cur[sem][k][kelas] = String(item[k]).trim();
          }
        });
        ["sakit", "izin", "alpa"].forEach(aKey => {
          if (item[aKey] !== undefined && String(item[aKey]).trim() !== "") {
            if (!cur[sem]._kehadiran) cur[sem]._kehadiran = {};
            if (!cur[sem]._kehadiran[aKey]) cur[sem]._kehadiran[aKey] = {};
            cur[sem]._kehadiran[aKey][kelas] = String(item[aKey]).trim();
          }
        });
        if (item.prestasi !== undefined && String(item.prestasi).trim() !== "") cur[sem]._prestasi = String(item.prestasi).trim();
        const jsonStr = JSON.stringify(cur);
        if (rowIndexMap[nisn]) sh.getRange(rowIndexMap[nisn], 2, 1, 2).setValues([[jsonStr, now]]);
        else { sh.appendRow([nisn, jsonStr, now]); rowIndexMap[nisn] = sh.getLastRow(); }
        dataMap[nisn] = cur; updated++;
      });
      logActivity_(role, "IMPOR_NILAI_CSV", "-", `Kelas ${kelas} ${sem.toUpperCase()}: ${updated} diperbarui, ${skippedDetails.length} dilewati`);
      return jsonResponse_({
        ok: true,
        message: `Impor nilai selesai: ${updated} diperbarui, ${skippedDetails.length} dilewati (Kelas ${kelas} ${sem.toUpperCase()}).`,
        skipped_details: skippedDetails
      });
    }

    if (body.action === "upload_photo") {
      if (!body.base64) return jsonResponse_({ ok: false, message: "Data foto kosong." });
      const folder = getOrCreatePhotoFolder_();
      const blob = Utilities.newBlob(Utilities.base64Decode(body.base64), body.mimeType || "image/jpeg", body.filename || ("foto_" + Date.now() + ".jpg"));
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      const url = "https://drive.google.com/file/d/" + file.getId() + "/view";
      logActivity_(role, "UPLOAD_FOTO", "-", "Mengunggah pas foto: " + file.getName());
      return jsonResponse_({ ok: true, url: url, message: "Foto berhasil diunggah ke Google Drive." });
    }

    if (body.action === "move_angkatan") {
      const nisn = String(body.nisn || "").trim();
      const fromAng = String(body.from_angkatan || "").replace(/[^0-9]/g, "");
      const toAng = String(body.to_angkatan || "").replace(/[^0-9]/g, "");
      if (!nisn || !fromAng || !toAng) return jsonResponse_({ ok: false, message: "Parameter tidak lengkap." });
      const shFrom = getOrCreateAngkatanSheet_(fromAng);
      const rowsFrom = shFrom.getDataRange().getValues();
      let foundRow = null; let foundIdx = -1;
      for (let i = 1; i < rowsFrom.length; i++) {
        if (String(rowsFrom[i][3]).trim() === nisn) { foundRow = rowsFrom[i]; foundIdx = i + 1; break; }
      }
      if (!foundRow) return jsonResponse_({ ok: false, message: "Siswa tidak ditemukan di Angkatan " + fromAng });
      const shTo = getOrCreateAngkatanSheet_(toAng);
      const rowsTo = shTo.getDataRange().getValues();
      for (let i = 1; i < rowsTo.length; i++) {
        if (String(rowsTo[i][3]).trim() === nisn) return jsonResponse_({ ok: false, message: "NISN " + nisn + " sudah ada di Angkatan " + toAng });
      }
      foundRow[0] = rowsTo.length; foundRow[1] = toAng; foundRow[18] = new Date();
      while (foundRow.length < HEADERS.length) foundRow.push("");
      shTo.appendRow(foundRow); shFrom.deleteRow(foundIdx);
      renumberNoUrut_(shFrom); renumberNoUrut_(shTo);
      logActivity_(role, "PINDAH_ANGKATAN", nisn, "Dari " + fromAng + " ke " + toAng + " (" + foundRow[5] + ")");
      return jsonResponse_({ ok: true, message: "Siswa berhasil dipindahkan ke Angkatan " + toAng + "." });
    }

    if (body.action === "save_settings") {
      const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SETTINGS);
      const settings = body.settings || {}; const rows = sh.getDataRange().getValues();
      const mapRow = {}; for (let i = 1; i < rows.length; i++) mapRow[String(rows[i][0]).trim()] = i + 1;
      SCHOOL_SETTING_KEYS.forEach(k => {
        if (settings[k] !== undefined) {
          if (mapRow[k]) sh.getRange(mapRow[k], 2).setValue(String(settings[k]));
          else sh.appendRow([k, String(settings[k]), k === "mapel_list" ? "Daftar & urutan mata pelajaran (JSON)" : "Identitas sekolah"]);
        }
      });
      logActivity_(role, "PENGATURAN", "-", "Memperbarui identitas sekolah / Logo / Kepsek / Mapel");
      return jsonResponse_({ ok: true, message: "Pengaturan berhasil disimpan." });
    }

    if (body.action === "backup") {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const stamp = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd_HHmm");
      const copyName = "BACKUP_BUKU_INDUK_SD_GMP_" + stamp;
      ss.copy(copyName);
      logActivity_(role, "BACKUP", "-", "Membuat salinan cadangan: " + copyName);
      return jsonResponse_({ ok: true, message: "Backup berhasil dibuat di Google Drive: " + copyName });
    }

    if (body.action === "save") {
      const nisn = String(body.nisn || "").trim(); const nik = String(body.nik || "").trim();
      if (!/^\d{10}$/.test(nisn)) return jsonResponse_({ ok: false, message: "NISN wajib 10 digit angka." });
      if (!/^\d{16}$/.test(nik)) return jsonResponse_({ ok: false, message: "NIK wajib 16 digit angka." });
      const angkatan = String(body.angkatan || "2026").trim();
      const sh = getOrCreateAngkatanSheet_(angkatan); const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][3]).trim() === nisn) return jsonResponse_({ ok: false, message: "NISN " + nisn + " sudah terdaftar." });
      }
      sh.appendRow([
        rows.length, angkatan, body.nis || "", nisn, nik, body.nama || "", body.jk || "L",
        body.tempat_lahir || "", body.tanggal_lahir || "", body.agama || "Islam", body.alamat || "",
        body.nama_ayah || "", body.nama_ibu || "", body.telepon || "", body.asal_sekolah || "",
        body.foto_url || "", body.catatan_mutasi || "", body.status || "Aktif", new Date(), extractExtraJson_(body)
      ]);
      logActivity_(role, "TAMBAH", nisn, "Menambahkan siswa: " + (body.nama || ""));
      return jsonResponse_({ ok: true, message: "Data berhasil disimpan." });
    }

    if (body.action === "update") {
      const angkatan = String(body.angkatan || "2026").trim();
      const targetNisn = String(body.nisn_lama || body.nisn || "").trim();
      const nisn = String(body.nisn || "").trim(); const nik = String(body.nik || "").trim();
      if (!/^\d{10}$/.test(nisn)) return jsonResponse_({ ok: false, message: "NISN wajib 10 digit angka." });
      if (!/^\d{16}$/.test(nik)) return jsonResponse_({ ok: false, message: "NIK wajib 16 digit angka." });
      const sh = getOrCreateAngkatanSheet_(angkatan); const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][3]).trim() === targetNisn) {
          sh.getRange(i + 1, 1, 1, HEADERS.length).setValues([[
            rows[i][0], angkatan, body.nis || "", nisn, nik, body.nama || "", body.jk || "L",
            body.tempat_lahir || "", body.tanggal_lahir || "", body.agama || "Islam", body.alamat || "",
            body.nama_ayah || "", body.nama_ibu || "", body.telepon || "", body.asal_sekolah || "",
            body.foto_url || "", body.catatan_mutasi || "", body.status || "Aktif", new Date(), extractExtraJson_(body)
          ]]);
          logActivity_(role, "EDIT/MUTASI", nisn, "Status: " + (body.status || "Aktif") + " | " + (body.nama || ""));
          return jsonResponse_({ ok: true, message: "Data siswa berhasil diperbarui." });
        }
      }
      return jsonResponse_({ ok: false, message: "Siswa tidak ditemukan." });
    }

    if (body.action === "delete") {
      const angkatan = String(body.angkatan || "2026").trim();
      const targetNisn = String(body.nisn || "").trim();
      const sh = getOrCreateAngkatanSheet_(angkatan); const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][3]).trim() === targetNisn) {
          const nama = rows[i][5]; sh.deleteRow(i + 1); renumberNoUrut_(sh);
          logActivity_(role, "HAPUS", targetNisn, "Menghapus permanen & merapikan no_urut: " + nama);
          return jsonResponse_({ ok: true, message: "Data siswa berhasil dihapus." });
        }
      }
      return jsonResponse_({ ok: false, message: "Siswa tidak ditemukan." });
    }

    if (body.action === "save_nilai") {
      const nisn = String(body.nisn || "").trim();
      if (!nisn) return jsonResponse_({ ok: false, message: "NISN kosong." });
      const sh = getOrCreateNilaiSheet_(); const rows = sh.getDataRange().getValues();
      const jsonStr = JSON.stringify(body.nilai || {});
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === nisn) {
          sh.getRange(i + 1, 2, 1, 2).setValues([[jsonStr, new Date()]]);
          logActivity_(role, "NILAI/ABSEN", nisn, "Memperbarui nilai, kehadiran, prestasi & kenaikan kelas");
          return jsonResponse_({ ok: true, message: "Data nilai, kehadiran & kenaikan kelas diperbarui." });
        }
      }
      sh.appendRow([nisn, jsonStr, new Date()]);
      logActivity_(role, "NILAI/ABSEN", nisn, "Menyimpan nilai, kehadiran, prestasi & kenaikan kelas baru");
      return jsonResponse_({ ok: true, message: "Data nilai, kehadiran & kenaikan kelas disimpan." });
    }

    if (body.action === "import") {
      const list = body.rows || [];
      if (!list.length) return jsonResponse_({ ok: false, message: "Tidak ada baris data untuk diimpor." });
      const angkatanDefault = String(body.angkatan || "2026").trim();
      const sh = getOrCreateAngkatanSheet_(angkatanDefault);
      const rows = sh.getDataRange().getValues();
      const existingNisn = new Set(rows.slice(1).map(r => String(r[3]).trim()));
      let added = 0; const skippedDetails = [];
      list.forEach((item, idx) => {
        const nisn = String(item.nisn || "").trim();
        const nik = String(item.nik || "").trim();
        const nama = String(item.nama || "(Tanpa Nama)").trim();
        if (!/^\d{10}$/.test(nisn)) { skippedDetails.push(`Baris ${idx + 2} (${nama}): NISN '${nisn}' bukan 10 digit angka`); return; }
        if (!/^\d{16}$/.test(nik)) { skippedDetails.push(`Baris ${idx + 2} (${nama}): NIK '${nik}' bukan 16 digit angka`); return; }
        if (existingNisn.has(nisn)) { skippedDetails.push(`Baris ${idx + 2} (${nama}): NISN '${nisn}' duplikat (sudah ada)`); return; }
        existingNisn.add(nisn);
        sh.appendRow([
          rows.length + added, String(item.angkatan || angkatanDefault).trim(), item.nis || "", nisn, nik,
          nama, item.jk || "L", item.tempat_lahir || "", item.tanggal_lahir || "",
          item.agama || "Islam", item.alamat || "", item.nama_ayah || "", item.nama_ibu || "",
          item.telepon || "", item.asal_sekolah || "", item.foto_url || "", item.catatan_mutasi || "", item.status || "Aktif", new Date(), extractExtraJson_(item)
        ]);
        added++;
      });
      logActivity_(role, "IMPOR_CSV", "-", `Berhasil: ${added}, Dilewati: ${skippedDetails.length}`);
      return jsonResponse_({
        ok: true,
        message: `Impor selesai: ${added} ditambahkan, ${skippedDetails.length} dilewati.`,
        skipped_details: skippedDetails
      });
    }

    return jsonResponse_({ ok: false, message: "Aksi POST tidak dikenali." });
  } catch (err) {
    return jsonResponse_({ ok: false, message: "Terjadi kesalahan: " + err.message });
  } finally {
    lock.releaseLock();
  }
}
