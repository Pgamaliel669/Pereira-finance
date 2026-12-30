"use strict";
/* Arranque Fase 2: IndexedDB manda.
   1) Migración versionada si procede (copia previa + rollback, origen intacto).
   2) Lectura principal desde IndexedDB -> PF_BOOT_STATE.
   3) saveState() escribe solo vía cola PF_PERSIST a IndexedDB.
   Fallback: si IndexedDB no existe/falla, se lee localStorage legado y se
   marca PF_IDB_FALLBACK para avisar; nunca se inventan datos. */
(function (root) {
  let persister = null;
  root.PF_BOOT = (async () => {
    try {
      const result = await root.PF_MIGRATIONS.migrate();
      root.PF_MIGRATION_RESULT = result;
      persister = root.PF_PERSISTENCE.createPersister(
        root.PF_DB, root.PF_VALIDATION, root.PF_MIGRATIONS.SCHEMA_VERSION);
      const doc = await root.PF_DB.getState();
      if (doc) persister.setRevision(doc.revision || 0);
      if (doc && doc.state) return { source: "indexeddb", state: doc.state, migration: result };
      const raw = root.localStorage.getItem(root.PF_MIGRATIONS.STORAGE_KEY);
      if (raw) return { source: "localstorage-legado", state: JSON.parse(raw), migration: result };
      return { source: "vacio", state: null, migration: result };
    } catch (e) {
      root.PF_IDB_FALLBACK = String(e && e.message || e);
      try {
        const raw = root.localStorage.getItem(root.PF_MIGRATIONS.STORAGE_KEY);
        return { source: "fallback-localstorage", state: raw ? JSON.parse(raw) : null, error: root.PF_IDB_FALLBACK };
      } catch (e2) { return { source: "vacio", state: null, error: root.PF_IDB_FALLBACK }; }
    }
  })();
  root.PF_PERSIST = function (state) {
    if (persister) return persister.persist(state);
    return root.PF_BOOT.then(() => persister ? persister.persist(state) : null);
  };
  root.PF_FLUSH = function () { return persister ? persister.flush() : root.PF_BOOT; };
  root.PF_PERSIST_STRICT = function (state) {
    if (persister) return persister.persistStrict(state);
    return root.PF_BOOT.then(() => {
      if (!persister) throw new Error("IndexedDB no disponible para persistir");
      return persister.persistStrict(state);
    });
  };
  root.addEventListener && root.addEventListener("beforeunload", () => { root.PF_FLUSH(); });
})(window);
