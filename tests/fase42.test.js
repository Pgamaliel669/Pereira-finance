"use strict";
/* Fase 4.2: cifrado AES-256-GCM/PBKDF2, descartes y recuperación 4.1.
   Datos ficticios; Web Crypto real de Node. */
const assert = require("assert");
const cryptoMod = require("../src/crypto-export.js");
const validation = require("../src/validation.js");
const { createBackups } = require("../src/backups.js");

const state = {
  categories: [{ id: "c1", name: "Comida", kind: "expense" }],
  accounts: [{ id: "a1", name: "Banco prueba", cents: 5000 }],
  movements: [{ id: "m1", type: "ingreso", concept: "Prueba", accountId: "a1", cents: 10000, date: "2026-12-30" }],
  transfers: [], budgets: [], payments: [], debts: [], goals: [],
};
function memDb() {
  const meta = new Map();
  return {
    getMeta: async (k) => (meta.has(k) ? JSON.parse(JSON.stringify(meta.get(k))) : null),
    putMeta: async (k, v) => { meta.set(k, v === null ? null : JSON.parse(JSON.stringify(v))); },
    log: () => {},
  };
}
(async () => {
  /* Contraseña correcta: ida y vuelta exacta, sobre versionado */
  const env = await cryptoMod.encryptState(state, "clave-de-prueba-42");
  assert.strictEqual(env.format, "pereira-finance-encrypted");
  assert.strictEqual(env.version, 1);
  assert.strictEqual(env.kdf.iterations, 600000);
  assert.ok(!JSON.stringify(env).includes("Banco prueba"), "el texto plano no aparece en el sobre");
  assert.ok(!JSON.stringify(env).includes("clave-de-prueba"), "la contraseña no aparece en el sobre");
  const back = await cryptoMod.decryptEnvelope(env, "clave-de-prueba-42");
  assert.deepStrictEqual(back, state);

  /* Salt/IV aleatorios: dos exportaciones difieren */
  const env2 = await cryptoMod.encryptState(state, "clave-de-prueba-42");
  assert.notStrictEqual(env.ciphertext, env2.ciphertext);
  assert.notStrictEqual(env.kdf.salt, env2.kdf.salt);

  /* Contraseña incorrecta rechazada */
  await assert.rejects(() => cryptoMod.decryptEnvelope(env, "otra-clave-distinta"), /contraseña incorrecta o archivo manipulado/);
  /* Contraseña corta rechazada al exportar */
  await assert.rejects(() => cryptoMod.encryptState(state, "corta"), /al menos 8/);

  /* Archivo manipulado: un byte del ciphertext cambiado -> GCM rechaza */
  const tampered = JSON.parse(JSON.stringify(env));
  const raw = Buffer.from(tampered.ciphertext, "base64"); raw[0] ^= 1;
  tampered.ciphertext = raw.toString("base64");
  await assert.rejects(() => cryptoMod.decryptEnvelope(tampered, "clave-de-prueba-42"), /autenticación fallida/);
  /* Cabecera manipulada (iteraciones rebajadas) rechazada */
  const weak = JSON.parse(JSON.stringify(env)); weak.kdf.iterations = 1000;
  await assert.rejects(() => cryptoMod.decryptEnvelope(weak, "clave-de-prueba-42"), /incompleto o corrupto/);

  /* Archivo incompleto */
  const trunc = JSON.parse(JSON.stringify(env)); trunc.ciphertext = trunc.ciphertext.slice(0, 8);
  await assert.rejects(() => cryptoMod.decryptEnvelope(trunc, "clave-de-prueba-42"), /incompleto|autenticación/);
  const noSalt = JSON.parse(JSON.stringify(env)); delete noSalt.kdf.salt;
  await assert.rejects(() => cryptoMod.decryptEnvelope(noSalt, "clave-de-prueba-42"), /incompleto o corrupto/);
  await assert.rejects(() => cryptoMod.decryptEnvelope({ movements: [] }, "x"), /no es una exportación cifrada/);

  /* Informe de descartes con motivos */
  const dirty = {
    accounts: [{ id: "a1", name: "OK", cents: 100 }, { id: "a2", name: "", cents: 100 }, "no-objeto"],
    movements: [{ id: "m1", concept: "OK", cents: 500 }, { id: "m2", concept: "", cents: 500 }, { id: "m3", concept: "Mal", cents: -5 }],
    transfers: [{ id: "t1", fromAccountId: "a1", toAccountId: "a1", cents: 100 }],
    debts: [{ id: "d1", name: "OK", cents: 100 }],
    goals: "no-es-lista",
  };
  const report = cryptoMod.analyzeImport(dirty);
  assert.strictEqual(report.accepted.accounts, 1);
  assert.strictEqual(report.accepted.movements, 1);
  assert.strictEqual(report.accepted.debts, 1);
  assert.strictEqual(report.totalRejected, 6);
  assert.ok(report.rejected.every((r) => r.reason && r.collection));
  assert.ok(report.rejected.some((r) => /misma cuenta/.test(r.reason)));
  assert.ok(report.rejected.some((r) => /no es una lista/.test(r.reason)));

  /* Importación válida cifrada con copia previa 4.1 + recuperación */
  const bk = createBackups(memDb(), validation);
  const current = JSON.parse(JSON.stringify(state));
  current.accounts[0].cents = 777;
  let applied = null;
  const imported = await cryptoMod.decryptEnvelope(env, "clave-de-prueba-42");
  await bk.guardedImport(current, imported, async (ns) => { applied = ns; }, async () => true);
  assert.deepStrictEqual(applied, state);
  const copies = await bk.list();
  assert.strictEqual(copies.length, 1);
  assert.strictEqual(copies[0].reason, "antes-de-importar");
  const restored = await bk.restore(copies[0].id);
  assert.strictEqual(restored.accounts[0].cents, 777, "recuperación del estado previo");

  /* Importación interrumpida: marcador y estado previo recuperable */
  const bk2 = createBackups(memDb(), validation);
  await assert.rejects(
    () => bk2.guardedImport(current, imported, async () => { throw new Error("interrupción simulada"); }, async () => true),
    /interrupción simulada/);
  const rec = await bk2.pendingRecovery();
  assert.ok(rec && rec.state.accounts[0].cents === 777, "recuperación tras interrupción");

  /* Cancelación antes de aplicar: analizar no modifica el origen */
  const snapshot = JSON.stringify(dirty);
  cryptoMod.analyzeImport(dirty);
  assert.strictEqual(JSON.stringify(dirty), snapshot);

  console.log("fase42 OK");
})().catch((e) => { console.error(e); process.exit(1); });
