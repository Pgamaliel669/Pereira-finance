"use strict";
/* Fase 3: operaciones UI contra IndexedDB simulada (DB en memoria con
   la misma interfaz que src/db.js) + helpers de integración. */
const assert = require("assert");
const V = require("../src/validation.js");
const UI = require("../src/ui.js");
const P = require("../src/persistence.js");

function memDb() {
  let doc = null;
  return {
    async getState() { return doc; },
    async putState(d) { doc = JSON.parse(JSON.stringify(d)); },
    _doc: () => doc,
  };
}
const base = () => ({ accounts: [{ id: "a1", name: "Banco", cents: 10000 }, { id: "a2", name: "Efectivo", cents: 5000 }],
  movements: [], transfers: [], budgets: [], payments: [], debts: [{ id: "d1", name: "Deuda", cents: 60000 }],
  goals: [{ id: "g1", name: "Meta", targetCents: 100000, savedCents: 0 }], categories: [] });

(async () => {
  const db = memDb();
  const persister = P.createPersister(db, V, 1);
  let s = base();
  // Ingreso y gasto actualizan saldo y persisten
  s.movements.push({ id: "m1", type: "ingreso", concept: "Nómina", accountId: "a1", cents: 138000, date: "2026-12-30" });
  s.accounts[0].cents = UI.balanceAfter(s.accounts[0].cents, s.movements[0]);
  assert.strictEqual(s.accounts[0].cents, 148000);
  s.movements.push({ id: "m2", type: "gasto", concept: "Alimentación", accountId: "a1", cents: 5000, date: "2026-12-30" });
  s.accounts[0].cents = UI.balanceAfter(s.accounts[0].cents, s.movements[1]);
  assert.strictEqual(s.accounts[0].cents, 143000);
  // Transferencia: mueve saldo, no es ingreso ni gasto
  s.transfers.push({ id: "t1", fromAccountId: "a1", toAccountId: "a2", cents: 10000, date: "2026-12-30" });
  s.accounts[0].cents -= 10000; s.accounts[1].cents += 10000;
  const sums = V.validateState(s).sums;
  assert.strictEqual(sums.incomeCents, 138000);
  assert.strictEqual(sums.expenseCents, 5000);
  // Validación previa: estado duplicado no se guarda
  const bad = JSON.parse(JSON.stringify(s)); bad.movements.push({ ...bad.movements[0] });
  assert.strictEqual(UI.validateBeforeSave(bad, V).ok, false);
  assert.strictEqual(UI.validateBeforeSave(s, V).ok, true);
  // Filtro historial sin acentos
  assert.strictEqual(UI.filterMovements(s.movements, { search: "alimentacion" }).length, 1);
  assert.strictEqual(UI.filterMovements(s.movements, { type: "ingreso" }).length, 1);
  // Persistir y "cerrar/abrir": leer de la DB simulada
  await persister.persist(s); await persister.flush();
  const reopened = await db.getState();
  assert.strictEqual(reopened.state.accounts[0].cents, 133000);
  assert.strictEqual(reopened.state.movements.length, 2);
  assert.strictEqual(reopened.state.debts[0].cents, 60000);
  console.log("fase3.test.js OK");
})().catch((e) => { console.error(e); process.exit(1); });
