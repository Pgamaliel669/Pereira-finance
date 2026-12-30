"use strict";
/* Arranque Fase 1: migra a IndexedDB y espeja cada guardado.
   localStorage sigue como caché de arranque síncrono de la UI actual;
   IndexedDB es el almacén principal y el origen nunca se borra aquí. */
(function (root) {
  root.PF_READY = (async () => {
    try {
      const result = await root.PF_MIGRATIONS.migrate();
      root.PF_MIGRATION_RESULT = result;
      /* Si IndexedDB tiene estado y localStorage está vacío (p. ej. caché
         limpiada), restaurar una sola vez y recargar. */
      const doc = await root.PF_DB.getState().catch(()=>null);
      if (doc && doc.state && !root.localStorage.getItem(root.PF_MIGRATIONS.STORAGE_KEY)
          && !root.sessionStorage.getItem("pf-idb-restored")) {
        root.localStorage.setItem(root.PF_MIGRATIONS.STORAGE_KEY, JSON.stringify(doc.state));
        root.sessionStorage.setItem("pf-idb-restored","1");
        root.location.reload();
      }
      return result;
    } catch (e) { return { status:"error", error:String(e) }; }
  })();
  let timer = null;
  root.PF_PERSIST = function (state) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!root.PF_DB || !root.PF_DB.available()) return;
      root.PF_DB.putState({ schemaVersion: root.PF_MIGRATIONS.SCHEMA_VERSION,
        updatedAt:new Date().toISOString(),
        checksum: root.PF_VALIDATION.checksum(state), state })
        .catch(err => root.PF_DB.log({ event:"persist-error", error:String(err) }));
    }, 150);
  };
})(window);
