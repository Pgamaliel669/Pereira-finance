"use strict";
/* Validación pura del estado financiero (sin DOM, testeable en Node). */
(function (root) {
  const COLLECTIONS = ["movements","accounts","budgets","payments","debts","goals","categories","transfers"];
  function dedupeById(list) {
    const seen = new Set(), out = [], duplicates = [];
    for (const item of list || []) {
      if (!item || typeof item !== "object") continue;
      const id = String(item.id || "");
      if (id && seen.has(id)) { duplicates.push(id); continue; }
      if (id) seen.add(id);
      out.push(item);
    }
    return { items: out, duplicates };
  }
  function validateState(state) {
    const errors = [];
    if (!state || typeof state !== "object" || Array.isArray(state)) return { ok:false, errors:["estado no es un objeto"], counts:{}, sums:{} };
    const counts = {}, sums = {};
    for (const key of COLLECTIONS) {
      const list = state[key] === undefined ? [] : state[key];
      if (!Array.isArray(list)) { errors.push(key+" no es una lista"); counts[key]=0; continue; }
      counts[key] = list.length;
      const { duplicates } = dedupeById(list);
      if (duplicates.length) errors.push(key+" con ids duplicados: "+duplicates.join(","));
    }
    const sum = (list, field) => (list||[]).reduce((a,x)=>a+(Number.isFinite(x&&x[field])?x[field]:0),0);
    sums.accountsCents = sum(state.accounts,"cents");
    sums.incomeCents = sum((state.movements||[]).filter(m=>m.type==="ingreso"),"cents");
    sums.expenseCents = sum((state.movements||[]).filter(m=>m.type!=="ingreso"),"cents");
    sums.transfersCents = sum(state.transfers,"cents");
    sums.debtsCents = sum(state.debts,"cents");
    for (const m of state.movements||[]) if (!Number.isFinite(m.cents)||m.cents<=0) errors.push("movimiento con importe inválido: "+(m.id||"?"));
    for (const t of state.transfers||[]) if (t.fromAccountId===t.toAccountId) errors.push("transferencia a la misma cuenta: "+(t.id||"?"));
    return { ok: errors.length===0, errors, counts, sums };
  }
  function checksum(state) {
    const s = JSON.stringify(state); let h = 5381;
    for (let i=0;i<s.length;i++) h = ((h<<5)+h+s.charCodeAt(i))>>>0;
    return h.toString(16);
  }
  const api = { COLLECTIONS, dedupeById, validateState, checksum };
  root.PF_VALIDATION = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
