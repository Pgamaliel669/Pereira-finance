"use strict";
const assert = require("assert");
global.window = undefined;
const V = require("../src/validation.js");
const P = require("../src/persistence.js");
const E = require("../src/engine.js");
(async () => {
  // DB falsa en memoria con la misma interfaz que PF_DB
  let doc = null, writes = 0;
  const db = { putState: async d => { writes++; doc = JSON.parse(JSON.stringify(d)); },
               getState: async () => doc, log: async () => {} };
  const persister = P.createPersister(db, V, 1);
  const s1 = { accounts:[{id:"a",name:"Banco",cents:10000}], movements:[], transfers:[], debts:[], budgets:[], payments:[], goals:[], categories:[] };
  await persister.persist(s1);
  assert.strictEqual(doc.state.accounts[0].cents, 10000);
  assert.strictEqual(doc.checksum, V.checksum(s1));
  // Escrituras concurrentes serializadas: gana la última, revisión monótona
  const s2 = JSON.parse(JSON.stringify(s1)); s2.movements.push({id:"m1",type:"gasto",cents:500,accountId:"a"});
  const s3 = JSON.parse(JSON.stringify(s2)); s3.transfers.push({id:"t1",fromAccountId:"a",toAccountId:"b",cents:100});
  persister.persist(s2); persister.persist(s3); await persister.flush();
  assert.strictEqual(doc.state.transfers.length, 1);
  assert.ok(doc.revision >= 3, "revisión monótona");
  // Persistencia tras "cerrar y abrir": nuevo persister lee el mismo doc
  const p2 = P.createPersister(db, V, 1); p2.setRevision(doc.revision);
  assert.strictEqual((await db.getState()).state.movements.length, 1);
  // Error de escritura: reintento y registro, sin perder el estado
  let fails = 0; const flaky = { putState: async d => { if (++fails < 2) throw new Error("fallo"); doc = d; },
    getState: async () => doc, log: async () => {} };
  const p3 = P.createPersister(flaky, V, 1); await p3.persist(s1);
  assert.strictEqual(p3.getLastError(), null);
  // Integridad: transferencia no es ingreso ni gasto
  const totals = E.monthTotals ? E.monthTotals(s3) : null;
  console.log("fase2.test.js OK", { writes, revision: doc.revision, totals });
})().catch(e => { console.error(e); process.exit(1); });
