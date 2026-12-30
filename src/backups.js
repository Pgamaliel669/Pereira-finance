"use strict";
/* Fase 4.1: protección contra pérdidas. Copias rotativas versionadas en
   meta de IndexedDB (máx. 5), copia automática antes de importar/borrar,
   restauración con validación de integridad (checksum + validateState),
   marcador de importación en curso para detectar interrupciones y
   recuperar desde la copia previa. Sin servicios externos. */
(function (root) {
  const MAX = 5, KEY = "backups_v1", PENDING = "pending_import_v1";
  function createBackups(db, validation) {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    async function list() { const b = await db.getMeta(KEY); return Array.isArray(b) ? b : []; }
    async function create(reason, state) {
      const v = validation.validateState(state);
      if (!v.ok) throw new Error("estado no válido para copia: " + v.errors[0]);
      const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        at: new Date().toISOString(), reason: String(reason || "manual"),
        checksum: validation.checksum(state), counts: v.counts, state: clone(state) };
      const all = [entry, ...(await list())].slice(0, MAX);
      await db.putMeta(KEY, all);
      const back = await list();
      if (!back.length || back[0].id !== entry.id || back[0].checksum !== entry.checksum)
        throw new Error("verificación de copia falló");
      return entry;
    }
    function verify(entry) {
      if (!entry || !entry.state) return { ok: false, errors: ["copia vacía"] };
      if (validation.checksum(entry.state) !== entry.checksum)
        return { ok: false, errors: ["checksum no coincide: copia corrupta"] };
      return validation.validateState(entry.state);
    }
    async function restore(id) {
      if (!id) throw new Error("restauración rechazada: falta el id de la copia");
      const entry = (await list()).find((b) => b.id === id);
      if (!entry) throw new Error("restauración rechazada: copia no encontrada: " + id);
      const v = verify(entry);
      if (!v.ok) throw new Error("restauración rechazada: " + v.errors[0]);
      return clone(entry.state);
    }
    /* Importación protegida: copia previa -> marcador -> aplicar -> verificar.
       Si algo falla o se interrumpe, queda el marcador y la copia previa. */
    async function guardedImport(currentState, newState, apply, confirmPersisted) {
      const backup = await create("antes-de-importar", currentState);
      await db.putMeta(PENDING, { at: new Date().toISOString(), backupId: backup.id });
      try {
        const v = validation.validateState(newState);
        if (!v.ok) throw new Error("importación no válida: " + v.errors[0]);
        await apply(clone(newState));
        /* Corrección auditoría: el marcador solo se retira tras confirmar
           persistencia completa e integridad del estado importado. */
        if (confirmPersisted) {
          const confirmed = await confirmPersisted(clone(newState));
          if (confirmed === false) throw new Error("persistencia de la importación no confirmada");
        }
        const v2 = validation.validateState(newState);
        if (!v2.ok) throw new Error("integridad tras importar no válida: " + v2.errors[0]);
        await db.putMeta(PENDING, null);
        return { backupId: backup.id };
      } catch (e) {
        if (db.log) db.log({ event: "import-failed", error: String(e && e.message || e), backupId: backup.id });
        throw e; /* marcador intacto: recuperación posible */
      }
    }
    async function pendingRecovery() {
      const p = await db.getMeta(PENDING);
      if (!p) return null;
      return { pending: p, state: await restore(p.backupId) };
    }
    async function clearPending() { await db.putMeta(PENDING, null); }
    /* Rechazo temporal: marcador y copia se conservan para reintentar. */
    async function deferRecovery() {
      const p = await db.getMeta(PENDING);
      if (!p) return null;
      const deferred = { ...p, deferredAt: new Date().toISOString() };
      await db.putMeta(PENDING, deferred);
      return deferred;
    }
    return { list, create, verify, restore, guardedImport, pendingRecovery, clearPending, deferRecovery, MAX };
  }
  const api = { createBackups };
  root.PF_BACKUPS = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
