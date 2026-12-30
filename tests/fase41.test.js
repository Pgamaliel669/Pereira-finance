"use strict";
const assert = require("assert");
const validation = require("../src/validation.js");
const { createBackups } = require("../src/backups.js");
const meta = new Map();
const db = { getMeta: async (k) => meta.get(k), putMeta: async (k, v) => meta.set(k, v), log: () => {} };
const st = (n) => ({ movements: [{ id: "m" + n, type: "ingreso", cents: 100 }], accounts: [{ id: "a", cents: 100 }], budgets: [], payments: [], debts: [], goals: [], categories: [], transfers: [] });
(async () => {
  const b = createBackups(db, validation);
  for (let i = 0; i < 7; i++) await b.create("prueba", st(i));
  assert.strictEqual((await b.list()).length, 5, "rotación máx 5");
  const restored = await b.restore();
  assert.strictEqual(restored.movements[0].id, "m6");
  // copia corrupta rechazada
  const all = await b.list(); all[0].state.movements[0].cents = 999; meta.set("backups_v1", all);
  await assert.rejects(() => b.restore(), /checksum/);
  // importación protegida ok + copia previa
  let applied = null;
  const r = await b.guardedImport(st(1), st(2), async (s) => { applied = s; });
  assert.ok(r.backupId && applied.movements[0].id === "m2");
  assert.strictEqual(await b.pendingRecovery(), null);
  // interrupción: apply falla, marcador y recuperación
  await assert.rejects(() => b.guardedImport(st(2), st(3), async () => { throw new Error("corte"); }));
  const rec = await b.pendingRecovery();
  assert.ok(rec && rec.state.movements[0].id === "m2", "recupera estado previo");
  await b.clearPending();
  console.log("fase41 OK");
})();
