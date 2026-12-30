"use strict";
/* Fase 3: integración UI <-> IndexedDB (helpers puros, testeables).
   La UI lee el estado cargado desde IndexedDB (PF_BOOT) y cada
   operación pasa por validateBeforeSave antes de persistir: si el
   estado es inconsistente no se escribe nada y se avisa. */
(function (root) {
  function validateBeforeSave(state, validation) {
    const V = validation || root.PF_VALIDATION;
    if (!V) return { ok: true, errors: [] };
    const r = V.validateState(state);
    return { ok: r.ok, errors: r.errors || [] };
  }
  /* Saldo de una cuenta tras aplicar un movimiento (sin mutar). */
  function balanceAfter(accountCents, movement) {
    const delta = movement.type === "ingreso" ? movement.cents : -movement.cents;
    return accountCents + delta;
  }
  /* Filtro de historial: búsqueda sin acentos, tipo, cuenta y rango. */
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function filterMovements(movements, f) {
    f = f || {};
    return (movements || []).filter((m) => {
      if (f.type && m.type !== f.type) return false;
      if (f.accountId && m.accountId !== f.accountId) return false;
      if (f.from && m.date < f.from) return false;
      if (f.to && m.date > f.to) return false;
      if (f.search && !norm(m.concept).includes(norm(f.search))) return false;
      return true;
    });
  }
  const api = { validateBeforeSave, balanceAfter, filterMovements };
  root.PF_UI = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
