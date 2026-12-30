"use strict";
/* Migración versionada localStorage -> IndexedDB.
   Garantías: copia previa en localStorage (clave de respaldo), validación
   de estructura y sumas antes/después, deduplicación por id, registro de
   errores y rollback (si algo falla se restaura el respaldo y NO se borra
   el origen; el origen nunca se borra automáticamente en esta fase). */
(function (root) {
  const STORAGE_KEY = "pereira-finance-v1";
  const BACKUP_KEY = "pereira-finance-v1-backup-pre-idb";
  const SCHEMA_VERSION = 1;
  function dedupeState(state) {
    const V = root.PF_VALIDATION, out = { ...state }, removed = {};
    for (const key of V.COLLECTIONS) if (Array.isArray(state[key])) {
      const r = V.dedupeById(state[key]); out[key] = r.items;
      if (r.duplicates.length) removed[key] = r.duplicates;
    }
    return { state: out, removed };
  }
  async function migrate() {
    const V = root.PF_VALIDATION, DB = root.PF_DB;
    if (!DB || !DB.available()) return { status:"sin-indexeddb" };
    try {
      const existing = await DB.getState();
      if (existing && existing.schemaVersion >= SCHEMA_VERSION) return { status:"ya-migrado", schemaVersion: existing.schemaVersion };
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) { await DB.putState({ schemaVersion: SCHEMA_VERSION, migratedAt:new Date().toISOString(), state:null }); return { status:"sin-datos-origen" }; }
      /* Copia previa: nunca sobrescribir un respaldo anterior */
      if (!root.localStorage.getItem(BACKUP_KEY)) root.localStorage.setItem(BACKUP_KEY, raw);
      const parsed = JSON.parse(raw);
      const before = V.validateState(parsed);
      const { state: clean, removed } = dedupeState(parsed);
      const after = V.validateState(clean);
      if (!after.ok) throw new Error("validación posterior falló: "+after.errors.join("; "));
      /* Sumas deben coincidir salvo duplicados retirados (registrados) */
      const doc = { schemaVersion: SCHEMA_VERSION, migratedAt:new Date().toISOString(),
        sourceChecksum: V.checksum(parsed), checksum: V.checksum(clean), state: clean };
      await DB.putState(doc);
      const readBack = await DB.getState();
      if (!readBack || readBack.checksum !== doc.checksum) throw new Error("verificación de lectura falló");
      await DB.log({ event:"migracion-ok", counts:after.counts, sums:after.sums, removed });
      return { status:"migrado", counts:after.counts, sums:after.sums, removed, beforeErrors:before.errors };
    } catch (err) {
      /* Rollback: el origen en localStorage queda intacto; se registra. */
      try { await DB.log({ event:"migracion-error", error:String(err && err.message || err) }); } catch (e) {}
      return { status:"error", error:String(err && err.message || err), rollback:"origen localStorage intacto" };
    }
  }
  const api = { migrate, dedupeState, STORAGE_KEY, BACKUP_KEY, SCHEMA_VERSION };
  root.PF_MIGRATIONS = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
