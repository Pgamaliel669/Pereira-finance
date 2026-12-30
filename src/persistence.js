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
    function persist(state) {
      const snapshot = JSON.parse(JSON.stringify(state));
      queue = queue.then(async () => {
        try { return await writeOnce(snapshot); }
        catch (e1) {
          try { return await writeOnce(snapshot); }
          catch (e2) {
            lastError = String(e2 && e2.message || e2);
            if (db.log) db.log({ event: "persist-error", error: lastError });
            if (root) root.PF_PERSIST_ERROR = lastError;
            return null;
          }
        }
      });
      return queue;
    }
    return { persist, flush: () => queue,
      setRevision: (r) => { revision = Math.max(revision, r || 0); },
      getRevision: () => revision, getLastError: () => lastError };
  }
  const api = { createPersister };
  root.PF_PERSISTENCE = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
