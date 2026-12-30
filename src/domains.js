"use strict";
/* Mapa de dominios: cada área usa el mismo estado y el motor único
   (src/engine.js); no se duplica lógica financiera por módulo. */
(function (root) {
  const api = {
    accounts:    { collection:"accounts",    label:"Cuentas" },
    movements:   { collection:"movements",   label:"Movimientos" },
    transfers:   { collection:"transfers",   label:"Transferencias" },
    budgets:     { collection:"budgets",     label:"Presupuestos" },
    debts:       { collection:"debts",       label:"Deudas" },
    goals:       { collection:"goals",       label:"Objetivos de ahorro" },
    forecasts:   { collection:null,          label:"Previsiones (solo lectura, sin datos nuevos)" },
    health:      { collection:null,          label:"Salud financiera (solo lectura)" },
  };
  root.PF_DOMAINS = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
