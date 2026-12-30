"use strict";
/* Preparación para Supabase (Fase futura): NO conectado, sin credenciales.
   Política de conflictos: nunca sobrescribir automáticamente importes,
   saldos ni movimientos en conflicto; se marcan para resolución manual. */
(function (root) {
  const api = {
    enabled: false,
    provider: "supabase (no conectado)",
    conflictPolicy: "manual: movimientos/importes/saldos en conflicto nunca se sobrescriben por último cambio",
    async push() { return { status:"desactivado" }; },
    async pull() { return { status:"desactivado" }; },
    detectConflicts(local, remote) {
      const conflicts = [], byId = new Map((remote||[]).map(x=>[x.id,x]));
      for (const item of local||[]) {
        const r = byId.get(item.id);
        if (r && JSON.stringify(r) !== JSON.stringify(item)) conflicts.push({ id:item.id, local:item, remote:r });
      }
      return conflicts;
    },
  };
  root.PF_SYNC = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
