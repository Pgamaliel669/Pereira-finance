"use strict";
/* IndexedDB: almacén local principal (Fase 1). Sin credenciales.
   Stores: state (documento único versionado), meta, migration_log. */
(function (root) {
  const DB_NAME = "pereira-finance", DB_VERSION = 1;
  let dbPromise = null;
  function open() {
    if (!("indexedDB" in root)) return Promise.reject(new Error("IndexedDB no disponible"));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
        if (!db.objectStoreNames.contains("migration_log")) db.createObjectStore("migration_log", { autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  function tx(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      t.onerror = () => reject(t.error);
    }));
  }
  const api = {
    available: () => "indexedDB" in root,
    getState: () => tx("state","readonly", s => s.get("current")),
    putState: (doc) => tx("state","readwrite", s => s.put(doc, "current")),
    getMeta: (k) => tx("meta","readonly", s => s.get(k)),
    putMeta: (k,v) => tx("meta","readwrite", s => s.put(v,k)),
    log: (entry) => tx("migration_log","readwrite", s => s.add({ at:new Date().toISOString(), ...entry })).catch(()=>null),
  };
  root.PF_DB = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
