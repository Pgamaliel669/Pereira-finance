"use strict";
/* Motor financiero puro y único para saldos: las transferencias mueven
   saldo entre cuentas y nunca cuentan como ingreso ni gasto. La UI
   existente conserva su presentación; este módulo es la referencia
   testeable y lo usa la verificación de migración. */
(function (root) {
  function computeBalances(state) {
    const balances = {};
    for (const a of state.accounts||[]) balances[a.id] = a.cents||0;
    let incomeCents = 0, expenseCents = 0;
    for (const m of state.movements||[]) {
      if (m.type === "ingreso") { incomeCents += m.cents; if (m.accountId in balances) balances[m.accountId] += m.cents; }
      else { expenseCents += m.cents; if (m.accountId in balances) balances[m.accountId] -= m.cents; }
    }
    for (const t of state.transfers||[]) {
      if (t.fromAccountId in balances) balances[t.fromAccountId] -= t.cents;
      if (t.toAccountId in balances) balances[t.toAccountId] += t.cents;
    }
    const totalCents = Object.values(balances).reduce((a,b)=>a+b,0);
    return { balances, incomeCents, expenseCents, totalCents,
      debtsCents: (state.debts||[]).reduce((a,d)=>a+(d.cents||0),0) };
  }
  const api = { computeBalances };
  root.PF_ENGINE = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
