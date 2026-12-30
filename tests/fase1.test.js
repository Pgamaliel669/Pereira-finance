"use strict";
/* Pruebas Fase 1 sin datos reales: node tests/fase1.test.js */
const assert = require("assert");
global.window = undefined;
const V = require("../src/validation.js");
const E = require("../src/engine.js");
const S = require("../src/sync.js");
const state = {
  accounts:[{id:"a1",name:"Banco",cents:10000},{id:"a2",name:"Efectivo",cents:5000}],
  movements:[
    {id:"m1",type:"ingreso",concept:"Nómina prueba",cents:100000,accountId:"a1",date:"2026-01-01"},
    {id:"m2",type:"gasto",concept:"Compra prueba",cents:2500,accountId:"a1",date:"2026-01-02"}],
  transfers:[{id:"t1",fromAccountId:"a1",toAccountId:"a2",cents:10000,date:"2026-01-03"}],
  budgets:[],payments:[],debts:[{id:"d1",name:"Deuda prueba",cents:20000}],goals:[],categories:[],
};
// Motor: transferencia no es ingreso ni gasto; total se conserva
const r = E.computeBalances(state);
assert.strictEqual(r.incomeCents,100000); assert.strictEqual(r.expenseCents,2500);
assert.strictEqual(r.balances.a1,10000+100000-2500-10000);
assert.strictEqual(r.balances.a2,15000);
assert.strictEqual(r.totalCents,15000+100000-2500);
// Validación e integridad
assert.strictEqual(V.validateState(state).ok,true);
const dup = JSON.parse(JSON.stringify(state)); dup.movements.push({...dup.movements[0]});
assert.strictEqual(V.validateState(dup).ok,false);
assert.strictEqual(V.dedupeById(dup.movements).items.length,2);
// Edición de movimiento recalcula saldo
const edited = JSON.parse(JSON.stringify(state)); edited.movements[1].cents=3000;
assert.strictEqual(E.computeBalances(edited).balances.a1, r.balances.a1-500);
// Conflictos sync: se detectan, nunca se sobrescriben solos
assert.strictEqual(S.enabled,false);
assert.strictEqual(S.detectConflicts([{id:"m1",cents:1}],[{id:"m1",cents:2}]).length,1);
console.log("OK fase1: motor, transferencias, validación, dedupe, edición, sync desactivado");
