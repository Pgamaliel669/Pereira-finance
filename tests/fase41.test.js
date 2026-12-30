"use strict";
const assert = require("assert");
const validation = require("../src/validation.js");
const { createBackups } = require("../src/backups.js");
const { createPersister } = require("../src/persistence.js");
const meta = new Map();
const db = { getMeta: async (k) => meta.get(k), putMeta: async (k, v) => meta.set(k, v), log: () => {} };
const st = (n) => ({ movements: [{ id: "m" + n, type: "ingreso", cents: 100 }], accounts: [{ id: "a", cents: 100 }], budgets: [], payments: [], debts: [], goals: [], categories: [], transfers: [] });
(async () => {
  const b = createBackups(db, validation);
  for (let i = 0; i < 7; i++) await b.create("prueba", st(i));
  assert.strictEqual((await b.list()).length, 5, "rotación máx 5");
  const restored = await b.restore((await b.list())[0].id);
  assert.strictEqual(restored.movements[0].id, "m6");
  // id inexistente o ausente: error explícito, nunca sustituye por la reciente
  await assert.rejects(() => b.restore("no-existe"), /copia no encontrada/);
  await assert.rejects(() => b.restore(), /falta el id/);
  assert.strictEqual((await b.restore((await b.list())[0].id)).movements[0].id, "m6", "datos intactos tras id inválido");
  // copia corrupta rechazada
  const all = await b.list(); all[0].state.movements[0].cents = 999; meta.set("backups_v1", all);
  await assert.rejects(() => b.restore(all[0].id), /checksum/);
  // importación protegida ok + copia previa
  let applied = null;
  const r = await b.guardedImport(st(1), st(2), async (s) => { applied = s; });
  assert.ok(r.backupId && applied.movements[0].id === "m2");
  assert.strictEqual(await b.pendingRecovery(), null);
  // interrupción: apply falla, marcador y recuperación
  await assert.rejects(() => b.guardedImport(st(2), st(3), async () => { throw new Error("corte"); }));
  const rec = await b.pendingRecovery();
  assert.ok(rec && rec.state.movements[0].id === "m2", "recupera estado previo");
  // rechazo temporal: marcador y copia se conservan; segundo intento ok
  await b.deferRecovery();
  const rec2 = await b.pendingRecovery();
  assert.ok(rec2 && rec2.pending.deferredAt && rec2.state.movements[0].id === "m2", "reintento tras rechazo");
  await b.clearPending();
  assert.strictEqual(await b.pendingRecovery(), null);
  // fallo de escritura/persistencia durante importación: marcador intacto
  await assert.rejects(
    () => b.guardedImport(st(4), st(5), async () => {}, async () => { throw new Error("fallo de escritura"); }),
    /fallo de escritura/);
  const rec3 = await b.pendingRecovery();
  assert.ok(rec3 && rec3.state.movements[0].id === "m4", "previo íntegro tras fallo de escritura");
  await b.clearPending();
  // confirmación falsa también conserva marcador
  await assert.rejects(() => b.guardedImport(st(5), st(6), async () => {}, async () => false), /no confirmada/);
  assert.ok(await b.pendingRecovery(), "marcador conservado si no se confirma");
  await b.clearPending();
  // interrupción después de confirmar persistencia: marcador retirado
  const okImp = await b.guardedImport(st(6), st(7), async () => {}, async () => true);
  assert.ok(okImp.backupId);
  assert.strictEqual(await b.pendingRecovery(), null, "sin marcador tras confirmar");
  // persistStrict: rechaza ante fallo de escritura, resuelve si escribe
  const failDb = { putState: async () => { throw new Error("quota"); }, getState: async () => null, log: () => {} };
  await assert.rejects(() => createPersister(failDb, validation, 1).persistStrict(st(1)), /quota/);
  let stored = null;
  const okDb = { putState: async (d) => { stored = d; }, getState: async () => stored, log: () => {} };
  const doc = await createPersister(okDb, validation, 1).persistStrict(st(1));
  assert.strictEqual(doc.checksum, validation.checksum(st(1)));
  console.log("fase41 OK");
})();
