"use strict";
/* Fase 2: IndexedDB es la fuente principal de lectura/escritura.
   Escrituras serializadas en cola (sin escrituras dobles inconsistentes),
   revisión monótona, checksum y verificación de lectura tras cada guardado.
   Ante error: reintento único, registro en migration_log y estado
   PF_PERSIST_ERROR visible; el estado en memoria no se pierde y el
   siguiente guardado reintenta. localStorage ya NO guarda datos
   financieros (solo tema y la copia previa de migración, intacta). */
(function (root) {
  function createPersister(db, validation, schemaVersion) {
    let queue = Promise.resolve(), revision = 0, lastError = null;
    async function writeOnce(state) {
      revision += 1;
      const doc = { schemaVersion, revision, updatedAt: new Date().toISOString(),
        checksum: validation.checksum(state), state: JSON.parse(JSON.stringify(state)) };
      await db.putState(doc);
      const back = await db.getState();
      if (!back || back.checksum !== doc.checksum || back.revision !== doc.revision)
        throw new Error("verificación de escritura falló");
      lastError = null; return doc;
    }
    function enqueue(state, strict) {
      const snapshot = JSON.parse(JSON.stringify(state));
      const task = queue.then(async () => {
        try { const doc = await writeOnce(snapshot); if (root) root.PF_PERSIST_ERROR = null; return doc; }
        catch (e1) {
          try { const doc = await writeOnce(snapshot); if (root) root.PF_PERSIST_ERROR = null; return doc; }
          catch (e2) {
            lastError = String(e2 && e2.message || e2);
            if (db.log) db.log({ event: "persist-error", error: lastError });
            if (root) root.PF_PERSIST_ERROR = lastError;
            if (strict) throw e2; /* corrección auditoría: fallo visible */
            return null;
          }
        }
      });
      queue = task.catch(() => null); /* la cola sigue viva tras un fallo */
      return task;
    }
    function persist(state) { return enqueue(state, false); }
    /* Escritura estricta: rechaza si no se confirma en IndexedDB. */
    function persistStrict(state) { return enqueue(state, true); }
    return { persist, persistStrict, flush: () => queue,
      setRevision: (r) => { revision = Math.max(revision, r || 0); },
      getRevision: () => revision, getLastError: () => lastError };
  }
  const api = { createPersister };
  root.PF_PERSISTENCE = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
