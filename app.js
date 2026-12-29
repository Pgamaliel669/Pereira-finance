"use strict";
/* ============================================================
   PEREIRA FINANCE — Personal Finance Manager (Fase 2, Módulos 1-6)
   Finanzas personales 100% manuales.
   - Datos solo en este navegador (localStorage).
   - Sin conexión bancaria, sin IBAN, sin tarjetas, sin claves.
   - Importes guardados en céntimos enteros para evitar errores.
   - Arranca vacío: ningún dato inventado. La demo es opcional,
     explícita y borrable.
   ============================================================ */

const STORAGE_KEY = "pereira-finance-v1";
const THEME_KEY = "pereira-finance-theme";

/* ---------- Estado ---------- */
const CATEGORY_COLORS = ["#17a673", "#c5a46d", "#2f80ed", "#e5534b", "#9b51e0", "#e8a33d", "#00b8a9", "#8995a5"];
const NO_CATEGORY = "Sin categoría";
const NO_CATEGORY_COLOR = "#8995a5";
/* Categorías base que ya usaba la v1: se siembran una sola vez como editables */
function baseCategories() {
  const exp = [["Comida",0],["Casa",1],["Transporte",2],["Familia",4],["Salud",3],["Suscripciones",5],["Deudas",6],["Otros",7]];
  const inc = [["Trabajo",0],["Otros",7]];
  return [
    ...exp.map(([name,i]) => ({ id: "base-exp-" + name.toLowerCase(), name, kind: "expense", color: CATEGORY_COLORS[i] })),
    ...inc.map(([name,i]) => ({ id: "base-inc-" + name.toLowerCase(), name, kind: "income", color: CATEGORY_COLORS[i] })),
  ];
}
function emptyState() {
  return { movements: [], accounts: [], budgets: [], payments: [], debts: [], goals: [], categories: baseCategories(), transfers: [], emergencyEssentialsCents: 0 };
}
function normName(v) { return String(v||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
/* Sanea cualquier estado (guardado o importado): descarta elementos
   corruptos o incompletos para que nunca rompan la app. */
function sanitizeState(p) {
  const s = emptyState();
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const num = (v) => (Number.isFinite(v) ? Math.round(v) : null);
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max || 120) : "");
  const id = (v) => (typeof v === "string" && v ? v : uid());
  /* Categorías: si la copia es v1 (sin categories) se siembran las base */
  if (Array.isArray(p.categories)) {
    const seen = new Set();
    s.categories = p.categories.filter((c) => c && typeof c === "object")
      .map((c) => ({ id: id(c.id), name: str(c.name, 40).trim(),
        kind: c.kind === "income" ? "income" : "expense",
        color: CATEGORY_COLORS.includes(c.color) ? c.color : CATEGORY_COLORS[0] }))
      .filter((c) => { if (!c.name) return false;
        const k = c.kind + "|" + normName(c.name); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  const resolveCat = (catId, catName, kind) => {
    const byId = s.categories.find((c) => c.id === catId && c.kind === kind);
    if (byId) return byId.id;
    const byName = s.categories.find((c) => c.kind === kind && normName(c.name) === normName(catName));
    return byName ? byName.id : "";
  };
  if (Array.isArray(p.accounts)) s.accounts = p.accounts.filter((a) => a && typeof a === "object")
    .map((a) => ({ id: id(a.id), name: str(a.name, 60), cents: num(a.cents) }))
    .filter((a) => a.cents !== null && a.name);
  if (Array.isArray(p.movements)) s.movements = p.movements.filter((m) => m && typeof m === "object")
    .map((m) => ({ id: id(m.id), type: m.type === "ingreso" ? "ingreso" : "gasto",
      concept: str(m.concept, 80),
      categoryId: resolveCat(str(m.categoryId, 60), str(m.category, 40), m.type === "ingreso" ? "income" : "expense"),
      accountId: str(m.accountId, 60), cents: num(m.cents),
      date: isValidIsoDate(m.date) ? m.date : todayIso() }))
    .filter((m) => m.cents !== null && m.cents > 0 && m.concept);
  /* Transferencias (Fase 2, Módulo 2): copias anteriores no las traen -> [] */
  if (Array.isArray(p.transfers)) {
    /* Se conservan aunque falte una cuenta (p. ej. borrada): nunca perder
       registros en silencio; la validación de saldos lo marca como error. */
    s.transfers = p.transfers.filter((t) => t && typeof t === "object")
      .map((t) => ({ id: id(t.id), fromAccountId: str(t.fromAccountId, 60), toAccountId: str(t.toAccountId, 60),
        concept: str(t.concept, 80).trim() || "Transferencia", cents: num(t.cents),
        date: isValidIsoDate(t.date) ? t.date : todayIso() }))
      .filter((t) => t.cents !== null && t.cents > 0 && t.fromAccountId !== t.toAccountId);
  }
  if (Array.isArray(p.budgets)) s.budgets = p.budgets.filter((b) => b && typeof b === "object")
    .map((b) => ({ id: id(b.id),
      categoryId: resolveCat(str(b.categoryId, 60), str(b.category, 40), "expense"),
      limitCents: num(b.limitCents) }))
    .filter((b) => b.limitCents !== null && b.limitCents > 0);
  if (Array.isArray(p.payments)) s.payments = p.payments.filter((x) => x && typeof x === "object")
    .map((x) => ({ id: id(x.id), name: str(x.name, 60), cents: num(x.cents),
      day: Math.min(31, Math.max(1, Math.round(Number(x.day)) || 1)) }))
    .filter((x) => x.cents !== null && x.cents > 0 && x.name);
  if (Array.isArray(p.debts)) s.debts = p.debts.filter((d) => d && typeof d === "object")
    .map((d) => ({ id: id(d.id), name: str(d.name, 60), cents: num(d.cents) }))
    .filter((d) => d.cents !== null && d.cents > 0 && d.name);
  /* Objetivos (Fase 3.2): migración aditiva. Las metas anteriores conservan
     id, nombre, objetivo y acumulado; description/deadline/kind/ops nacen
     vacíos y el acumulado previo queda como saldo inicial sin historial. */
  if (Array.isArray(p.goals)) s.goals = p.goals.filter((g) => g && typeof g === "object")
    .map((g) => ({ id: id(g.id), name: str(g.name, 60), description: str(g.description, 160),
      targetCents: num(g.targetCents), savedCents: Math.max(0, num(g.savedCents) || 0),
      deadline: isValidIsoDate(g.deadline) ? g.deadline : "",
      kind: ["vivienda", "emergencia", "personal"].includes(g.kind) ? g.kind : "personal",
      ops: Array.isArray(g.ops) ? g.ops.filter((o) => o && typeof o === "object")
        .map((o) => ({ id: id(o.id), type: o.type === "retiro" ? "retiro" : "aporte",
          cents: num(o.cents), accountId: str(o.accountId, 60),
          date: isValidIsoDate(o.date) ? o.date : todayIso(), note: str(o.note, 80) }))
        .filter((o) => o.cents !== null && o.cents > 0) : [] }))
    .filter((g) => g.targetCents !== null && g.targetCents > 0 && g.name);
  s.emergencyEssentialsCents = Math.max(0, num(p.emergencyEssentialsCents) || 0);
  return s;
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeState(JSON.parse(raw)) || emptyState();
  } catch (e) { /* JSON corrupto: estado vacío, la app no se rompe */ }
  return emptyState();
}
let state = loadState();
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ---------- Dinero: euros <-> céntimos ---------- */
const eurFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
function fmt(cents) { return eurFmt.format(cents / 100); }
function toCents(euros) { return Math.round(Number(euros) * 100); }

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text == null ? "" : text);
  return div.innerHTML;
}
function $(id) { return document.getElementById(id); }
let toastTimer = null, toastUndoFn = null;
function toast(msg, undoFn) {
  const t = $("toast");
  $("toastMsg").textContent = msg;
  toastUndoFn = undoFn || null;
  $("toastUndo").hidden = !undoFn;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; toastUndoFn = null; }, undoFn ? 7000 : 2600);
}
/* Confirmación propia accesible antes de eliminar (Fase 2, Módulo 4) */
function confirmDelete(title, rows) {
  return new Promise((resolve) => {
    const dlg = $("confirmDialog");
    $("confirmTitle").textContent = title;
    $("confirmDetails").innerHTML = rows.map(([k, v]) =>
      `<div><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`).join("");
    if (typeof dlg.showModal !== "function") {
      resolve(confirm(title + "\n" + rows.map(([k, v]) => k + ": " + v).join("\n")));
      return;
    }
    const done = (val) => { cleanup(); if (dlg.open) dlg.close(); resolve(val); };
    const onOk = () => done(true), onCancel = () => done(false);
    const onClose = () => { cleanup(); resolve(false); };
    function cleanup() {
      $("confirmOk").removeEventListener("click", onOk);
      $("confirmCancel").removeEventListener("click", onCancel);
      dlg.removeEventListener("close", onClose);
    }
    $("confirmOk").addEventListener("click", onOk);
    $("confirmCancel").addEventListener("click", onCancel);
    dlg.addEventListener("close", onClose);
    dlg.showModal();
    $("confirmCancel").focus();
  });
}
$("toastUndo").addEventListener("click", () => {
  const fn = toastUndoFn; toastUndoFn = null;
  $("toast").hidden = true; clearTimeout(toastTimer);
  if (fn) fn();
});
/* Guardia anti doble pulsación: un envío cada vez por formulario */
function createSubmitGuard() {
  let busy = false;
  return { tryBegin() { if (busy) return false; busy = true; return true; },
           end() { busy = false; }, get busy() { return busy; } };
}
const formGuards = {};
function beginSubmit(form) {
  const guard = formGuards[form.id] || (formGuards[form.id] = createSubmitGuard());
  if (!guard.tryBegin()) return false;
  form.querySelectorAll('button[type="submit"]').forEach((b) => { b.disabled = true; });
  setTimeout(() => {
    guard.end();
    form.querySelectorAll('button[type="submit"]').forEach((b) => { b.disabled = false; });
  }, 700);
  return true;
}

/* ---------- Fechas ---------- */
function todayIso() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
/* Fecha ISO válida por componentes locales, sin pasar por UTC:
   convertir la medianoche local a ISO (UTC) en zonas positivas como
   Madrid cae en el día anterior y rechazaba fechas válidas. */
function isValidIsoDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return false;
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(y, m - 1, day);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === day;
}
function monthKey(iso) { return iso.slice(0, 7); }
function currentMonthKey() { return todayIso().slice(0, 7); }
function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
}
function nextPaymentDate(day) {
  const now = new Date();
  const clamp = (y, m) => Math.min(day, new Date(y, m + 1, 0).getDate());
  let d = new Date(now.getFullYear(), now.getMonth(), clamp(now.getFullYear(), now.getMonth()));
  if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    const nm = now.getMonth() + 1;
    d = new Date(now.getFullYear(), nm, clamp(now.getFullYear(), nm));
  }
  return d;
}

/* ---------- Cálculos desde datos reales ---------- */
function monthMovements(key) { return state.movements.filter((m) => monthKey(m.date) === key); }
function sumType(list, type) { return list.filter((m) => m.type === type).reduce((s, m) => s + m.cents, 0); }
function accountsTotalCents() { return state.accounts.reduce((s, a) => s + a.cents, 0); }
function debtsTotalCents() { return state.debts.reduce((s, d) => s + d.cents, 0); }
function goalsSavedCents() { return state.goals.reduce((s, g) => s + g.savedCents, 0); }

/* ---------- Objetivos y ahorro (Fase 3.2) ----------
   Aportar mueve dinero cuenta -> objetivo y retirar lo devuelve.
   Nunca son ingreso/gasto ordinario: viven fuera de movements, así que
   dashboard, presupuestos e inteligencia no los cuentan. Patrimonio =
   cuentas + objetivos - deudas, sin doble conteo porque el dinero
   aportado ya salió de la cuenta. */
function goalRemainingCents(g) { return Math.max(0, g.targetCents - g.savedCents); }
function goalProgressPct(g) { return g.targetCents > 0 ? Math.min(100, Math.round((g.savedCents / g.targetCents) * 100)) : 0; }
function monthsUntilDeadline(deadline, today) {
  if (!isValidIsoDate(deadline)) return null;
  const [y1, m1, d1] = (today || todayIso()).split("-").map(Number);
  const [y2, m2, d2] = deadline.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) + (d2 >= d1 ? 0 : -1);
  return months;
}
function goalMonthlyNeededCents(g, today) {
  const remaining = goalRemainingCents(g);
  if (remaining === 0) return 0;
  const months = monthsUntilDeadline(g.deadline, today);
  if (months === null) return null;
  if (months <= 0) return remaining;
  return Math.ceil(remaining / months);
}
function goalNetRhythmCents(g) {
  const ops = (g.ops || []).filter((o) => isValidIsoDate(o.date));
  if (!ops.length) return null;
  const net = ops.reduce((s, o) => s + (o.type === "aporte" ? o.cents : -o.cents), 0);
  const first = ops.map((o) => o.date).sort()[0];
  const months = Math.max(1, monthsUntilDeadline(todayIso(), first) + 1);
  return Math.round(net / months);
}
function applyGoalOp(g, op, dir) {
  const acc = state.accounts.find((a) => a.id === op.accountId);
  const sign = op.type === "aporte" ? 1 : -1;
  /* Sin clamp: al editar se deshace y reaplica, y un clamp intermedio
     descuadraría el acumulado si hubo retiradas entre medias. */
  g.savedCents += dir * sign * op.cents;
  if (acc) acc.cents -= dir * sign * op.cents;
}
function addGoalOp(goalId, data) {
  const g = state.goals.find((x) => x.id === goalId);
  if (!g) return { error: "El objetivo ya no existe" };
  if (!data.cents || data.cents <= 0) return { error: "Importe no válido: debe ser mayor que 0" };
  if (!state.accounts.some((a) => a.id === data.accountId)) return { error: "Elige la cuenta de la operación" };
  if (data.type === "retiro" && data.cents > g.savedCents)
    return { error: "No puedes retirar más de lo acumulado (" + fmt(g.savedCents) + ")" };
  const op = { id: uid(), type: data.type === "retiro" ? "retiro" : "aporte",
    cents: data.cents, accountId: data.accountId,
    date: isValidIsoDate(data.date) ? data.date : todayIso(), note: String(data.note || "").slice(0, 80) };
  g.ops = g.ops || []; g.ops.push(op); applyGoalOp(g, op, 1);
  return { op, goal: g };
}
function editGoalOp(goalId, opId, data) {
  const g = state.goals.find((x) => x.id === goalId);
  const op = g && (g.ops || []).find((o) => o.id === opId);
  if (!g || !op) return { error: "La operación ya no existe" };
  if (!data.cents || data.cents <= 0) return { error: "Importe no válido" };
  if (!state.accounts.some((a) => a.id === data.accountId)) return { error: "Elige la cuenta" };
  const savedAfterUndo = g.savedCents - (op.type === "aporte" ? op.cents : -op.cents);
  if (data.type === "retiro" && data.cents > savedAfterUndo)
    return { error: "No puedes retirar más de lo acumulado" };
  applyGoalOp(g, op, -1);
  op.type = data.type === "retiro" ? "retiro" : "aporte";
  op.cents = data.cents; op.accountId = data.accountId;
  op.date = isValidIsoDate(data.date) ? data.date : op.date; op.note = String(data.note || "").slice(0, 80);
  applyGoalOp(g, op, 1);
  return { op, goal: g };
}
function removeGoalOp(goalId, opId) {
  const g = state.goals.find((x) => x.id === goalId);
  if (!g) return null;
  const idx = (g.ops || []).findIndex((o) => o.id === opId);
  if (idx < 0) return null;
  const op0 = g.ops[idx];
  if (g.savedCents - (op0.type === "aporte" ? op0.cents : -op0.cents) < 0) return null;
  const [op] = g.ops.splice(idx, 1);
  applyGoalOp(g, op, -1);
  return { goalId, op, index: idx };
}
function restoreGoalOp(removed) {
  const g = state.goals.find((x) => x.id === removed.goalId);
  if (!g || (g.ops || []).some((o) => o.id === removed.op.id)) return false;
  g.ops.splice(Math.min(removed.index, g.ops.length), 0, removed.op);
  applyGoalOp(g, removed.op, 1);
  return true;
}
function emergencyFundInfo(s) {
  s = s || state;
  const manual = Math.max(0, s.emergencyEssentialsCents || 0);
  const paymentsSum = (s.payments || []).reduce((a, p) => a + (p.cents || 0), 0);
  const essentials = manual > 0 ? manual : paymentsSum;
  const source = manual > 0 ? "manual" : (paymentsSum > 0 ? "pagos" : "");
  const goal = (s.goals || []).find((g) => g.kind === "emergencia") || null;
  const saved = goal ? goal.savedCents : 0;
  const rhythm = goal ? goalNetRhythmCents(goal) : null;
  return { essentials, source, goal, saved, rhythm,
    targets: [3, 6, 9].map((months) => ({ months, cents: essentials * months,
      pct: essentials > 0 ? Math.min(100, Math.round((saved / (essentials * months)) * 100)) : 0,
      monthsNeeded: essentials > 0 && rhythm && rhythm > 0 && saved < essentials * months
        ? Math.ceil((essentials * months - saved) / rhythm) : (saved >= essentials * months && essentials > 0 ? 0 : null) })) };
}
function accountName(id) {
  const a = state.accounts.find((x) => x.id === id);
  return a ? a.name : "Sin cuenta";
}
function categoryOf(id) { return state.categories.find((c) => c.id === id) || null; }
function categoryName(id) { const c = categoryOf(id); return c ? c.name : NO_CATEGORY; }
function categoryColor(id) { const c = categoryOf(id); return c ? c.color : NO_CATEGORY_COLOR; }
function categoriesOfKind(kind) { return state.categories.filter((c) => c.kind === kind); }
function fillCategorySelect(sel, kind, includeNone) {
  const current = sel.value;
  sel.innerHTML = (includeNone ? `<option value="">${NO_CATEGORY}</option>` : "") +
    categoriesOfKind(kind).map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  if ([...sel.options].some((o) => o.value === current)) sel.value = current;
}

/* ---------- Navegación entre pantallas ---------- */
function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + name));
  document.querySelectorAll("[data-nav]").forEach((b) => {
    const on = b.getAttribute("data-nav") === name;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $("sideMenu").hidden = true;
  $("menuToggle").setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (name === "dashboard") drawChart();
  if (name === "revision") renderAudit();
}
document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-nav]");
  if (nav) showScreen(nav.getAttribute("data-nav"));
});
$("menuToggle").addEventListener("click", () => {
  const menu = $("sideMenu");
  menu.hidden = !menu.hidden;
  $("menuToggle").setAttribute("aria-expanded", String(!menu.hidden));
});

/* ---------- Tema claro / oscuro persistente ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  $("themeSelect").value = theme;
  drawChart();
}
$("themeToggle").addEventListener("click", () => {
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});
$("themeSelect").addEventListener("change", (e) => applyTheme(e.target.value));

/* ---------- Gráfico ingresos vs gastos (canvas propio) ---------- */
function lastMonths(n) {
  const out = []; const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
  }
  return out;
}
function drawChart() {
  const canvas = $("incomeExpenseChart");
  if (!canvas) return;
  const months = lastMonths(6);
  const data = months.map((k) => {
    const list = monthMovements(k);
    return { key: k, income: sumType(list, "ingreso"), expense: sumType(list, "gasto") };
  });
  const hasData = data.some((d) => d.income > 0 || d.expense > 0);
  $("chartEmpty").hidden = hasData;
  canvas.hidden = !hasData;
  if (!hasData) return;

  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, pad = 34, base = H - 34;
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  ctx.clearRect(0, 0, W, H);
  const max = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);
  const groupW = (W - pad * 2) / data.length;
  const barW = Math.min(34, groupW / 3);
  ctx.strokeStyle = dark ? "#3A4552" : "#D9E0E6";
  ctx.beginPath(); ctx.moveTo(pad, base); ctx.lineTo(W - pad, base); ctx.stroke();
  ctx.font = "13px system-ui, sans-serif"; ctx.textAlign = "center";
  data.forEach((d, i) => {
    const cx = pad + groupW * i + groupW / 2;
    const ih = (d.income / max) * (base - 30);
    const eh = (d.expense / max) * (base - 30);
    ctx.fillStyle = "#247C78";
    ctx.fillRect(cx - barW - 3, base - ih, barW, ih);
    ctx.fillStyle = "#D65B5B";
    ctx.fillRect(cx + 3, base - eh, barW, eh);
    ctx.fillStyle = dark ? "#AEB9C4" : "#4E6172";
    const label = new Date(d.key + "-01T00:00:00").toLocaleDateString("es-ES", { month: "short" });
    ctx.fillText(label, cx, base + 20);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#247C78"; ctx.fillRect(pad, 8, 12, 12);
  ctx.fillStyle = dark ? "#F3F5F7" : "#142536"; ctx.fillText("Ingresos", pad + 18, 19);
  ctx.fillStyle = "#D65B5B"; ctx.fillRect(pad + 110, 8, 12, 12);
  ctx.fillStyle = dark ? "#F3F5F7" : "#142536"; ctx.fillText("Gastos", pad + 128, 19);
}

/* ---------- Render general ---------- */
function movementItem(m, withActions) {
  const sign = m.type === "ingreso" ? "+" : "−";
  const cls = m.type === "ingreso" ? "income" : "expense";
  const actions = withActions
    ? `<span class="item-actions">
         <button class="btn ghost small" type="button" data-edit-movement="${m.id}">Editar</button>
         <button class="btn ghost small" type="button" data-delete-movement="${m.id}">Borrar</button>
       </span>` : "";
  return `<div class="item">
    <div><strong>${escapeHtml(m.concept)}</strong>
    <small>${escapeHtml(categoryName(m.categoryId))} · ${escapeHtml(m.date)} · ${escapeHtml(accountName(m.accountId))}</small></div>
    <span class="amount ${cls}">${sign}${fmt(m.cents)}</span>${actions}
  </div>`;
}
function emptyMsg(text) { return `<p class="empty">${escapeHtml(text)}</p>`; }

function render() {
  const key = currentMonthKey();
  const list = monthMovements(key);
  const income = sumType(list, "ingreso");
  const expense = sumType(list, "gasto");
  const accounts = accountsTotalCents();
  const debts = debtsTotalCents();

  /* Dashboard */
  $("netWorth").textContent = fmt(accounts + goalsSavedCents() - debts);
  $("availableMoney").textContent = fmt(accounts);
  $("accountsTotal").textContent = fmt(accounts);
  $("monthIncome").textContent = fmt(income);
  $("monthExpense").textContent = fmt(expense);
  $("monthRemaining").textContent = fmt(income - expense);
  $("debtsTotal").textContent = fmt(debts);

  /* Gastos por categoría */
  const byCat = {};
  list.filter((m) => m.type === "gasto").forEach((m) => { const k = m.categoryId || ""; byCat[k] = (byCat[k] || 0) + m.cents; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  $("categoryBreakdown").innerHTML = cats.length === 0
    ? emptyMsg("Aún no hay gastos este mes. Cuando registres uno, aquí verás en qué categorías se va tu dinero.")
    : cats.map(([catId, cents]) => `
        <div class="cat-row"><span><span class="cat-dot" style="background:${categoryColor(catId)}" aria-hidden="true"></span>${escapeHtml(categoryName(catId))}</span><strong>${fmt(cents)}</strong>
        <div class="bar"><div style="width:${expense ? Math.round((cents / expense) * 100) : 0}%;background:${categoryColor(catId)}"></div></div></div>`).join("");

  /* Últimos movimientos y próximos pagos */
  const recent = historyItems(false).slice(0, 5);
  $("recentMovements").innerHTML = recent.length ? recent.map((x) => x.html).join("")
    : emptyMsg("Todavía no hay movimientos. Añade el primero en Movimientos.");
  $("upcomingPayments").innerHTML = upcomingPaymentsHtml(3);

  /* Movimientos: historial con buscador y filtros (solo vista) */
  fillFilterSelects();
  renderHistory();
  fillDetailSelects();
  renderDetail();

  /* Selector de cuenta del formulario */
  const sel = $("movementAccount");
  const current = sel.value;
  sel.innerHTML = '<option value="">Sin cuenta</option>' +
    state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join("");
  sel.value = current;


  /* Selectores de transferencia */
  ["transferFrom", "transferTo"].forEach((idSel) => {
    const s2 = $(idSel); const cur = s2.value;
    s2.innerHTML = '<option value="">Elige cuenta</option>' +
      state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)} (${fmt(a.cents)})</option>`).join("");
    if ([...s2.options].some((o) => o.value === cur)) s2.value = cur;
  });
  $("transferHint").hidden = state.accounts.length >= 2;

  /* Cuentas */
  $("accountList").innerHTML = state.accounts.length ? state.accounts.map((a) => `
    <div class="item"><div><strong>${escapeHtml(a.name)}</strong><small>Cuenta manual</small></div>
    <span class="amount">${fmt(a.cents)}</span>
    <span class="item-actions"><button class="btn ghost small" type="button" data-delete-account="${a.id}">Borrar</button></span></div>`).join("")
    : emptyMsg("Sin cuentas. Añade tu efectivo o tu banco con el saldo que tú escribas.");

  /* Presupuestos con alerta */
  $("budgetList").innerHTML = state.budgets.length ? state.budgets.map((b) => {
    const spent = byCat[b.categoryId || ""] || 0;
    const pct = b.limitCents ? Math.round((spent / b.limitCents) * 100) : 0;
    const over = spent > b.limitCents;
    return `<div class="item"><div style="flex:1;min-width:200px">
      <strong><span class="cat-dot" style="background:${categoryColor(b.categoryId)}" aria-hidden="true"></span>${escapeHtml(categoryName(b.categoryId))}</strong>
      <small>${fmt(spent)} de ${fmt(b.limitCents)} (${pct}%)</small>
      <div class="bar${over ? " over" : ""}"><div style="width:${Math.min(pct, 100)}%"></div></div>
      ${over ? `<small class="alert">⚠ Presupuesto superado por ${fmt(spent - b.limitCents)}</small>` : ""}
      </div>
      <span class="item-actions"><button class="btn ghost small" type="button" data-delete-budget="${b.id}">Borrar</button></span></div>`;
  }).join("") : emptyMsg("Sin presupuestos. Pon un límite mensual a una categoría, por ejemplo Comida.");

  /* Pagos */
  $("paymentList").innerHTML = state.payments.length ? upcomingPaymentsHtml(0, true)
    : emptyMsg("Sin pagos recurrentes. Añade alquiler, luz, suscripciones…");

  /* Deudas */
  $("debtList").innerHTML = state.debts.length ? state.debts.map((d) => `
    <div class="item"><strong>${escapeHtml(d.name)}</strong>
    <span class="amount expense">${fmt(d.cents)}</span>
    <span class="item-actions">
      <button class="btn ghost small" type="button" data-pay-debt="${d.id}">Abonar</button>
      <button class="btn ghost small" type="button" data-delete-debt="${d.id}">Borrar</button>
    </span></div>`).join("")
    : emptyMsg("Sin deudas registradas. 🎉");

  /* Objetivos y ahorro (Fase 3.2) */
  renderGoals();

  fillCategorySelect($("movementCategory"), $("movementType").value === "ingreso" ? "income" : "expense", true);
  fillCategorySelect($("budgetCategory"), "expense", true);
  renderCategories();
  renderReview(income, expense);
  drawChart();
}


/* ---------- Objetivos y ahorro: render (Fase 3.2) ---------- */
function renderGoals() {
  const goalSel = $("goalOpGoal"), accSel = $("goalOpAccount");
  if (goalSel && accSel) {
    const curG = goalSel.value, curA = accSel.value;
    goalSel.innerHTML = state.goals.length
      ? state.goals.map((g) => `<option value="${g.id}">${escapeHtml(g.name)} (${fmt(g.savedCents)})</option>`).join("")
      : '<option value="">Sin objetivos todavía</option>';
    accSel.innerHTML = state.accounts.length
      ? state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)} (${fmt(a.cents)})</option>`).join("")
      : '<option value="">Sin cuentas todavía</option>';
    if ([...goalSel.options].some((o) => o.value === curG)) goalSel.value = curG;
    if ([...accSel.options].some((o) => o.value === curA)) accSel.value = curA;
    $("goalOpHint").hidden = state.goals.length > 0 && state.accounts.length > 0;
  }
  const em = emergencyFundInfo(state);
  const emEl = $("emergencyPanel");
  if (emEl) {
    if (!em.essentials) {
      emEl.innerHTML = emptyMsg("Sin datos suficientes: escribe tus gastos esenciales mensuales o registra pagos recurrentes y calcularemos la cobertura de 3, 6 y 9 meses. No recomendamos ninguna cantidad sin tus datos.");
    } else {
      const src = em.source === "manual" ? "según los gastos esenciales que escribiste"
        : "estimado desde tus pagos recurrentes registrados (si falta alguno, el real es mayor)";
      emEl.innerHTML = `<p class="note">Gastos esenciales: <strong>${fmt(em.essentials)}/mes</strong>, ${src}. ` +
        (em.goal ? `Acumulado en «${escapeHtml(em.goal.name)}»: <strong>${fmt(em.saved)}</strong>.`
                 : "Crea el objetivo con la plantilla «Fondo de emergencia familiar» para acumular aquí.") + "</p>" +
        em.targets.map((t) => `<div class="goal-emergency-row"><span>${t.months} meses: <strong>${fmt(t.cents)}</strong></span>
          <span>${t.pct}%${t.monthsNeeded === 0 ? " · completado" : t.monthsNeeded ? " · a tu ritmo, ~" + t.monthsNeeded + " mes(es)" : " · ritmo aún sin estimar"}</span>
          <div class="bar"><div style="width:${t.pct}%"></div></div></div>`).join("");
    }
    const essInput = $("emergencyEssentials");
    if (essInput && document.activeElement !== essInput && state.emergencyEssentialsCents > 0)
      essInput.value = (state.emergencyEssentialsCents / 100).toFixed(2);
  }
  $("goalList").innerHTML = state.goals.length ? state.goals.map((g) => {
    const pct = goalProgressPct(g), remaining = goalRemainingCents(g);
    const monthly = goalMonthlyNeededCents(g);
    const rhythm = goalNetRhythmCents(g);
    const done = remaining === 0;
    const ops = [...(g.ops || [])].sort((a, b) => b.date.localeCompare(a.date));
    const opsHtml = ops.length ? ops.map((o) => `
      <div class="item goal-op"><div><strong>${o.type === "aporte" ? "Aportación" : "Retirada"}</strong>
      <small>${escapeHtml(o.date)} · ${escapeHtml(accountName(o.accountId))}${o.note ? " · " + escapeHtml(o.note) : ""}</small></div>
      <span class="amount ${o.type === "aporte" ? "income" : "expense"}">${o.type === "aporte" ? "+" : "−"}${fmt(o.cents)}</span>
      <span class="item-actions">
        <button class="btn ghost small" type="button" data-edit-goal-op="${g.id}|${o.id}">Editar</button>
        <button class="btn ghost small" type="button" data-delete-goal-op="${g.id}|${o.id}">Borrar</button>
      </span></div>`).join("")
      : emptyMsg("Sin aportaciones registradas todavía" + (g.savedCents > 0 ? " (el acumulado viene de antes de esta fase)" : "") + ".");
    return `<article class="card panel goal-card"><div class="goal-head">
      <div><strong>${escapeHtml(g.name)}</strong>${done ? ' <span class="goal-done">Completado</span>' : ""}
      ${g.description ? `<small>${escapeHtml(g.description)}</small>` : ""}
      <small>${fmt(g.savedCents)} de ${fmt(g.targetCents)} (${pct}%) · te faltan ${fmt(remaining)}${g.deadline ? " · fecha límite " + escapeHtml(g.deadline) : " · sin fecha límite"}</small>
      <small>${done ? "Meta alcanzada. Puedes retirar el dinero a tu cuenta cuando quieras."
        : monthly !== null ? "Para llegar a tiempo: ahorra unos " + fmt(monthly) + " al mes."
        : rhythm !== null && rhythm > 0 ? "Sin fecha límite. Tu ritmo medio es " + fmt(rhythm) + " al mes."
        : "Sin fecha límite: aporta a tu ritmo."}</small></div>
      <span class="goal-pct" aria-hidden="true">${pct}%</span></div>
      <div class="bar goal-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso de ${escapeHtml(g.name)}"><div style="width:${pct}%"></div></div>
      <span class="item-actions goal-actions">
        <button class="btn ghost small" type="button" data-goal-op-focus="${g.id}">Aportar / retirar</button>
        <button class="btn ghost small" type="button" data-edit-goal="${g.id}">Editar</button>
        <button class="btn ghost small" type="button" data-delete-goal="${g.id}">Eliminar</button>
      </span>
      <details class="goal-history"><summary>Historial de aportaciones y retiradas (${ops.length})</summary>${opsHtml}</details>
    </article>`;
  }).join("") : emptyMsg("Sin objetivos todavía. Empieza con una plantilla o crea el tuyo: tú pones el importe y el plazo.");
}

function upcomingPaymentsHtml(limit, withActions) {
  if (!state.payments.length) return emptyMsg("Sin pagos próximos registrados.");
  const sorted = [...state.payments]
    .map((p) => ({ ...p, next: nextPaymentDate(p.day) }))
    .sort((a, b) => a.next - b.next);
  const shown = limit ? sorted.slice(0, limit) : sorted;
  return shown.map((p) => `
    <div class="item"><div><strong>${escapeHtml(p.name)}</strong>
    <small>Próximo: ${p.next.toLocaleDateString("es-ES", { day: "numeric", month: "long" })} · día ${p.day} de cada mes</small></div>
    <span class="amount expense">${fmt(p.cents)}</span>
    ${withActions ? `<span class="item-actions"><button class="btn ghost small" type="button" data-delete-payment="${p.id}">Borrar</button></span>` : ""}
    </div>`).join("");
}


/* ---------- Inteligencia financiera (Fase 3.1) ----------
   Análisis de SOLO LECTURA, 100% local: no muta estado ni localStorage,
   no usa APIs ni IA externa. Las transferencias nunca cuentan como
   ingreso ni gasto. Umbrales documentados:
   - Aumento significativo: categoría del mes actual >= media de meses
     anteriores con datos * 1,30 y diferencia >= 20 €.
   - Presupuesto en alerta: gastado >= 80 % del límite del mes actual.
   - Ingreso probablemente recurrente (estimación): mismo concepto y
     categoría en >= 3 meses distintos. */
function intelPrevMonthKey(key) {
  let [y, m] = key.split("-").map(Number); m -= 1;
  if (m === 0) { m = 12; y -= 1; }
  return y + "-" + String(m).padStart(2, "0");
}
function intelMonthKeysBack(today, n) {
  const out = []; let key = today.slice(0, 7);
  for (let i = 0; i < n; i++) { out.unshift(key); key = intelPrevMonthKey(key); }
  return out;
}
function analyzeFinances(s, today) {
  s = s || state; today = today || todayIso();
  const cur = today.slice(0, 7), prev = intelPrevMonthKey(cur);
  const movs = (s.movements || []).filter((m) => m && m.cents > 0 && /^\d{4}-\d{2}-\d{2}$/.test(m.date || ""));
  const catName = (id) => { const c = (s.categories || []).find((x) => x.id === id); return c ? c.name : NO_CATEGORY; };
  const catColor = (id) => { const c = (s.categories || []).find((x) => x.id === id); return c ? c.color : NO_CATEGORY_COLOR; };
  const accName = (id) => { const a = (s.accounts || []).find((x) => x.id === id); return a ? a.name : "Sin cuenta"; };
  const byMonth = {};
  movs.forEach((m) => {
    const k = m.date.slice(0, 7);
    byMonth[k] = byMonth[k] || { key: k, income: 0, expense: 0, count: 0 };
    byMonth[k][m.type === "ingreso" ? "income" : "expense"] += m.cents;
    byMonth[k].count += 1;
  });
  const monthsWithData = Object.keys(byMonth).sort();
  const monthly = monthsWithData.map((k) => ({ ...byMonth[k], balance: byMonth[k].income - byMonth[k].expense }));
  const totalIncome = monthly.reduce((a, m) => a + m.income, 0);
  const totalExpense = monthly.reduce((a, m) => a + m.expense, 0);
  const curM = byMonth[cur] || { income: 0, expense: 0, count: 0 };
  const prevM = byMonth[prev] || { income: 0, expense: 0, count: 0 };
  const accountsTotal = (s.accounts || []).reduce((a, x) => a + x.cents, 0);
  const goalsSaved = (s.goals || []).reduce((a, x) => a + x.savedCents, 0);
  const debtsTotal = (s.debts || []).reduce((a, x) => a + x.cents, 0);
  const netWorth = accountsTotal + goalsSaved - debtsTotal;
  const avgBalance = monthly.length ? Math.round(monthly.reduce((a, m) => a + m.balance, 0) / monthly.length) : null;
  const avgIncome = monthly.length ? Math.round(totalIncome / monthly.length) : null;
  const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 1000) / 10 : null;
  const incomeExpenseRatio = totalExpense > 0 ? Math.round((totalIncome / totalExpense) * 100) / 100 : null;
  const positiveBalances = monthly.filter((m) => m.balance > 0);
  const savingCapacity = positiveBalances.length
    ? Math.round(positiveBalances.reduce((a, m) => a + m.balance, 0) / positiveBalances.length) : null;
  const fixedMonthly = (s.payments || []).reduce((a, p) => a + p.cents, 0);
  const fixedWeight = fixedMonthly > 0 && avgIncome > 0 ? Math.round((fixedMonthly / avgIncome) * 1000) / 10 : null;

  const groupSum = (list, keyFn, nameFn, colorFn) => {
    const map = {};
    list.forEach((m) => { const k = keyFn(m); map[k] = map[k] || { id: k, name: nameFn(m), color: colorFn ? colorFn(m) : null, cents: 0, count: 0 }; map[k].cents += m.cents; map[k].count += 1; });
    return Object.values(map).sort((a, b) => b.cents - a.cents);
  };
  const expenses = movs.filter((m) => m.type !== "ingreso");
  const incomes = movs.filter((m) => m.type === "ingreso");
  const expenseByCategory = groupSum(expenses, (m) => m.categoryId || "", (m) => catName(m.categoryId), (m) => catColor(m.categoryId))
    .map((g) => ({ ...g, share: totalExpense > 0 ? Math.round((g.cents / totalExpense) * 1000) / 10 : 0 }));
  const incomeByCategory = groupSum(incomes, (m) => m.categoryId || "", (m) => catName(m.categoryId), (m) => catColor(m.categoryId));
  const incomeByAccount = groupSum(incomes, (m) => m.accountId || "", (m) => accName(m.accountId));

  /* Aumentos significativos por categoría: mes actual vs media anterior */
  const priorKeys = monthsWithData.filter((k) => k < cur);
  const increases = [];
  if (priorKeys.length) {
    const catIds = [...new Set(expenses.map((m) => m.categoryId || ""))];
    catIds.forEach((id) => {
      const curCents = expenses.filter((m) => (m.categoryId || "") === id && m.date.slice(0, 7) === cur)
        .reduce((a, m) => a + m.cents, 0);
      const priorAvg = Math.round(priorKeys.reduce((a, k) => a + expenses
        .filter((m) => (m.categoryId || "") === id && m.date.slice(0, 7) === k)
        .reduce((x, m) => x + m.cents, 0), 0) / priorKeys.length);
      if (priorAvg > 0 && curCents >= priorAvg * 1.3 && curCents - priorAvg >= 2000)
        increases.push({ categoryId: id, name: catName(id), currentCents: curCents, priorAvgCents: priorAvg,
          diffCents: curCents - priorAvg, pct: Math.round(((curCents - priorAvg) / priorAvg) * 100) });
    });
  }

  /* Ingresos recurrentes vs puntuales (estimación) */
  const incGroups = {};
  incomes.forEach((m) => {
    const k = normName(m.concept) + "|" + (m.categoryId || "");
    incGroups[k] = incGroups[k] || { concept: m.concept, category: catName(m.categoryId), months: new Set(), cents: 0, count: 0 };
    incGroups[k].months.add(m.date.slice(0, 7)); incGroups[k].cents += m.cents; incGroups[k].count += 1;
  });
  const recurringIncome = Object.values(incGroups).filter((g) => g.months.size >= 3)
    .map((g) => ({ concept: g.concept, category: g.category, months: g.months.size, cents: g.cents, count: g.count }))
    .sort((a, b) => b.cents - a.cents);
  const oneOffIncomeCents = incomes.filter((m) =>
    incGroups[normName(m.concept) + "|" + (m.categoryId || "")].months.size < 3)
    .reduce((a, m) => a + m.cents, 0);

  /* Presupuestos del mes actual */
  const budgetAlerts = (s.budgets || []).map((b) => {
    const spent = expenses.filter((m) => (m.categoryId || "") === (b.categoryId || "") && m.date.slice(0, 7) === cur)
      .reduce((a, m) => a + m.cents, 0);
    return { categoryId: b.categoryId || "", name: catName(b.categoryId), spentCents: spent,
      limitCents: b.limitCents, pct: b.limitCents > 0 ? Math.round((spent / b.limitCents) * 100) : 0 };
  }).filter((b) => b.pct >= 80).sort((a, b) => b.pct - a.pct);

  /* Duplicados posibles */
  const dupMap = {};
  movs.forEach((m) => {
    const k = [m.type, normName(m.concept), m.cents, m.date, m.accountId || ""].join("|");
    dupMap[k] = dupMap[k] || { concept: m.concept, cents: m.cents, date: m.date, count: 0 };
    dupMap[k].count += 1;
  });
  const duplicates = Object.values(dupMap).filter((d) => d.count > 1);

  const negativeMonths = monthly.filter((m) => m.balance < 0);
  const insufficient = movs.length === 0 || monthsWithData.length < 2 || totalIncome === 0;

  /* Evolución 6 meses + patrimonio reconstruido (deudas/metas actuales constantes) */
  const evolution = intelMonthKeysBack(today, 6).map((k) => {
    const m = byMonth[k] || { income: 0, expense: 0 };
    const after = monthly.filter((x) => x.key > k).reduce((a, x) => a + x.balance, 0);
    return { key: k, income: m.income, expense: m.expense, balance: m.income - m.expense,
      netWorthCents: netWorth - after };
  });
  const pctChange = (now, before) => before > 0 ? Math.round(((now - before) / before) * 100) : null;

  const alerts = [];
  increases.forEach((i) => alerts.push(`Gasto en «${i.name}» sube a ${fmt(i.currentCents)} este mes, un ${i.pct} % más que tu media anterior (${fmt(i.priorAvgCents)}).`));
  budgetAlerts.forEach((b) => alerts.push(b.pct >= 100
    ? `Presupuesto de «${b.name}» superado: ${fmt(b.spentCents)} de ${fmt(b.limitCents)} (${b.pct} %).`
    : `Presupuesto de «${b.name}» al ${b.pct} %: ${fmt(b.spentCents)} de ${fmt(b.limitCents)}.`));
  duplicates.forEach((d) => alerts.push(`Posible duplicado: «${d.concept}» ${fmt(d.cents)} el ${d.date} aparece ${d.count} veces.`));
  negativeMonths.forEach((m) => alerts.push(`En ${monthLabel(m.key)} gastaste ${fmt(m.expense)} e ingresaste ${fmt(m.income)}: balance ${fmt(m.balance)}.`));
  if (insufficient) alerts.push(movs.length === 0
    ? "Sin movimientos registrados todavía: no hay datos para un diagnóstico. Apunta tu primer ingreso o gasto."
    : "Datos insuficientes para un diagnóstico completo: hacen falta ingresos y al menos dos meses con movimientos para comparar.");

  const facts = [], estimates = [];
  if (expenseByCategory.length && totalExpense > 0)
    facts.push({ text: `Tu mayor gasto es «${expenseByCategory[0].name}»: ${fmt(expenseByCategory[0].cents)}, el ${expenseByCategory[0].share} % de todo lo gastado.`,
      why: "Es la categoría donde un recorte pequeño se nota más, porque concentra la mayor parte." });
  if (savingsRate !== null)
    facts.push({ text: savingsRate >= 0
      ? `Tu tasa de ahorro histórica es del ${savingsRate} %: de cada 100 € que ingresas, te quedan ${savingsRate} €.`
      : `Tu tasa de ahorro histórica es del ${savingsRate} %: gastas más de lo que ingresas según tus registros.`,
      why: "Sale de tus ingresos y gastos totales registrados, sin transferencias." });
  if (negativeMonths.length)
    facts.push({ text: `Tienes ${negativeMonths.length} mes(es) con gastos superiores a los ingresos.`,
      why: "Revisar qué pasó en esos meses ayuda a prever el próximo gasto fuerte." });
  if (budgetAlerts.length)
    facts.push({ text: `Vigila «${budgetAlerts[0].name}»: va al ${budgetAlerts[0].pct} % de su presupuesto este mes.`,
      why: "A este ritmo puede superarlo antes de fin de mes." });
  if (savingCapacity !== null)
    estimates.push({ text: `Capacidad de ahorro estimada: unos ${fmt(savingCapacity)} en un mes bueno.`,
      why: "Es la media del balance de tus meses en positivo; es una estimación, no una promesa." });
  if (recurringIncome.length)
    estimates.push({ text: `Ingreso probablemente recurrente: «${recurringIncome[0].concept}» aparece en ${recurringIncome[0].months} meses (${fmt(recurringIncome[0].cents)} en total).`,
      why: "Se repite en 3 o más meses; trátalo como base y los ingresos puntuales como extra." });
  if (fixedWeight !== null)
    estimates.push({ text: `Tus pagos recurrentes registrados suman ${fmt(fixedMonthly)} al mes, el ${fixedWeight} % de tu ingreso mensual medio.`,
      why: "Es el peso de tus gastos fijos identificados; si falta alguno por registrar, el peso real es mayor." });

  return { today, currentKey: cur, prevKey: prev, movementCount: movs.length,
    monthsWithData, monthly, totalIncome, totalExpense,
    current: { income: curM.income, expense: curM.expense, balance: curM.income - curM.expense },
    previous: { income: prevM.income, expense: prevM.expense, balance: prevM.income - prevM.expense },
    incomeChangePct: pctChange(curM.income, prevM.income),
    expenseChangePct: pctChange(curM.expense, prevM.expense),
    avgBalance, avgIncome, accountsTotal, goalsSaved, debtsTotal, netWorth,
    available: accountsTotal, savingsRate, incomeExpenseRatio, savingCapacity,
    fixedMonthly, fixedWeight, expenseByCategory, incomeByCategory, incomeByAccount,
    increases, recurringIncome, oneOffIncomeCents, budgetAlerts, duplicates,
    negativeMonths, insufficient, evolution, alerts, facts, estimates };
}

function intelBars(rows, total) {
  if (!rows.length) return emptyMsg("Sin datos todavía.");
  return rows.slice(0, 6).map((r) => {
    const pct = total > 0 ? Math.max(2, Math.round((r.cents / total) * 100)) : 0;
    return `<div class="intel-row"><span><span class="cat-dot" style="background:${r.color || NO_CATEGORY_COLOR}" aria-hidden="true"></span>${escapeHtml(r.name)}</span>
      <strong>${fmt(r.cents)}${r.share !== undefined ? " · " + r.share + " %" : ""}</strong></div>
      <div class="intel-bar" aria-hidden="true"><span style="width:${pct}%;background:${r.color || NO_CATEGORY_COLOR}"></span></div>`;
  }).join("");
}
function intelChart(evolution) {
  const max = Math.max(...evolution.flatMap((m) => [m.income, m.expense]), 1);
  const W = 640, H = 220, base = 180, groupW = W / evolution.length, barW = 34;
  const bars = evolution.map((m, i) => {
    const cx = groupW * i + groupW / 2;
    const ih = Math.round((m.income / max) * 140), eh = Math.round((m.expense / max) * 140);
    const label = new Date(m.key + "-01T00:00:00").toLocaleDateString("es-ES", { month: "short" });
    return `<rect x="${cx - barW - 3}" y="${base - ih}" width="${barW}" height="${ih}" fill="#247C78"><title>${escapeHtml(monthLabel(m.key))} ingresos ${fmt(m.income)}</title></rect>
      <rect x="${cx + 3}" y="${base - eh}" width="${barW}" height="${eh}" fill="#D65B5B"><title>${escapeHtml(monthLabel(m.key))} gastos ${fmt(m.expense)}</title></rect>
      <text x="${cx}" y="${base + 22}" text-anchor="middle" class="intel-svg-label">${escapeHtml(label)}</text>`;
  }).join("");
  return `<svg class="intel-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de ingresos y gastos de los últimos 6 meses">
    <rect x="8" y="6" width="12" height="12" fill="#247C78"></rect><text x="26" y="17" class="intel-svg-label">Ingresos</text>
    <rect x="118" y="6" width="12" height="12" fill="#D65B5B"></rect><text x="136" y="17" class="intel-svg-label">Gastos</text>
    <line x1="8" y1="${base}" x2="${W - 8}" y2="${base}" stroke="currentColor" opacity=".35"/>${bars}</svg>`;
}
function renderIntelligence() {
  const box = $("intelligencePanel");
  if (!box) return;
  const a = analyzeFinances();
  if (a.movementCount === 0) {
    box.innerHTML = `<p class="empty">Aún no hay movimientos registrados, así que no hay diagnóstico que hacer. Apunta tu primer ingreso o gasto y aquí verás tu análisis, calculado solo en tu móvil.</p>
      <div class="intel-kpis">
        <div><span>Patrimonio neto</span><strong>${fmt(a.netWorth)}</strong><small>Cuentas + metas − deudas</small></div>
        <div><span>Dinero disponible</span><strong>${fmt(a.available)}</strong><small>Saldo total en cuentas</small></div>
      </div>`;
    return;
  }
  const pctTxt = (p) => p === null ? "sin mes anterior con datos" : (p >= 0 ? "+" : "") + p + " % frente al mes anterior";
  const recHtml = (list) => list.length
    ? `<ul class="audit-list">${list.map((r) => `<li><strong>${escapeHtml(r.text)}</strong><br><small>Por qué: ${escapeHtml(r.why)}</small></li>`).join("")}</ul>`
    : emptyMsg("Sin recomendaciones con los datos actuales.");
  box.innerHTML = `
    <h4 class="intel-head">A. Diagnóstico</h4>
    <div class="intel-kpis">
      <div><span>Ingresos totales</span><strong class="income">${fmt(a.totalIncome)}</strong><small>${a.monthsWithData.length} mes(es) con datos</small></div>
      <div><span>Gastos totales</span><strong class="expense">${fmt(a.totalExpense)}</strong><small>Sin transferencias</small></div>
      <div><span>Balance de este mes</span><strong>${fmt(a.current.balance)}</strong><small>Ingresos ${fmt(a.current.income)} − gastos ${fmt(a.current.expense)}</small></div>
      <div><span>Balance mensual medio</span><strong>${a.avgBalance === null ? "—" : fmt(a.avgBalance)}</strong><small>Media de meses con datos</small></div>
      <div><span>Patrimonio neto</span><strong>${fmt(a.netWorth)}</strong><small>Cuentas + metas − deudas</small></div>
      <div><span>Dinero disponible</span><strong>${fmt(a.available)}</strong><small>Saldo total en cuentas</small></div>
      <div><span>Porcentaje de ahorro</span><strong>${a.savingsRate === null ? "—" : a.savingsRate + " %"}</strong><small>${a.savingsRate === null ? "Faltan ingresos registrados" : "De lo ingresado, lo que te queda"}</small></div>
    </div>
    <h4 class="intel-head">B. Análisis de gastos</h4>
    ${intelBars(a.expenseByCategory, a.totalExpense)}
    <p class="note">Este mes gastas ${fmt(a.current.expense)} (${pctTxt(a.expenseChangePct)}).</p>
    ${intelChart(a.evolution)}
    <h4 class="intel-head">C. Análisis de ingresos</h4>
    <p class="note">Este mes ingresas ${fmt(a.current.income)} (${pctTxt(a.incomeChangePct)}).</p>
    <p class="intel-sub">Por categoría</p>${intelBars(a.incomeByCategory, a.totalIncome)}
    <p class="intel-sub">Por cuenta</p>${intelBars(a.incomeByAccount, a.totalIncome)}
    ${a.recurringIncome.length
      ? `<p class="note">Probablemente recurrentes (estimación): ${a.recurringIncome.map((r) => `«${escapeHtml(r.concept)}» en ${r.months} meses`).join("; ")}. Ingresos puntuales: ${fmt(a.oneOffIncomeCents)}.</p>`
      : `<p class="note">Aún no se detectan ingresos recurrentes: haría falta el mismo ingreso en 3 o más meses. Todo lo registrado cuenta como puntual por ahora.</p>`}
    <h4 class="intel-head">D. Indicadores</h4>
    <table class="audit-table">
      <tr><td>Tasa de ahorro</td><td><strong>${a.savingsRate === null ? "—" : a.savingsRate + " %"}</strong></td><td>Lo que te queda de cada 100 € ingresados</td></tr>
      <tr><td>Ingresos / gastos</td><td><strong>${a.incomeExpenseRatio === null ? "—" : a.incomeExpenseRatio}</strong></td><td>Por encima de 1 ingresas más de lo que gastas</td></tr>
      <tr><td>Capacidad de ahorro estimada</td><td><strong>${a.savingCapacity === null ? "—" : fmt(a.savingCapacity)}</strong></td><td>Media de tus meses en positivo (estimación)</td></tr>
      <tr><td>Peso de gastos fijos</td><td><strong>${a.fixedWeight === null ? "—" : a.fixedWeight + " %"}</strong></td><td>${a.fixedMonthly > 0 ? "Pagos recurrentes registrados: " + fmt(a.fixedMonthly) + "/mes" : "Sin pagos recurrentes identificados"}</td></tr>
    </table>
    <p class="intel-sub">Evolución del patrimonio (reconstruida)</p>
    <table class="audit-table"><tr><th>Mes</th><th>Balance</th><th>Patrimonio al cierre</th></tr>
      ${a.evolution.map((m) => `<tr><td>${escapeHtml(monthLabel(m.key))}</td><td>${fmt(m.balance)}</td><td><strong>${fmt(m.netWorthCents)}</strong></td></tr>`).join("")}
    </table>
    <p class="note">Patrimonio reconstruido desde hoy con tus movimientos; deudas y metas se toman como están ahora, así que es una aproximación honesta, no un registro histórico guardado.</p>
    <h4 class="intel-head">E. Alertas</h4>
    ${a.alerts.length ? `<ul class="audit-list warning">${a.alerts.map((x) => `<li>⚠ ${escapeHtml(x)}</li>`).join("")}</ul>`
      : `<p class="empty">Sin alertas: nada sube de forma significativa ni hay presupuestos en riesgo.</p>`}
    <h4 class="intel-head">F. Recomendaciones</h4>
    <p class="intel-sub">Hechos calculados</p>${recHtml(a.facts)}
    <p class="intel-sub">Estimaciones</p>${recHtml(a.estimates)}`;
}

function renderReview(income, expense) {
  renderIntelligence();
  const key = currentMonthKey();
  const balance = income - expense;
  const savingRate = income > 0 ? Math.round((balance / income) * 100) : null;
  $("monthlyReview").innerHTML = `
    <table>
      <tr><td>Mes</td><td><strong>${escapeHtml(monthLabel(key))}</strong></td></tr>
      <tr><td>Ingresos</td><td class="income">${fmt(income)}</td></tr>
      <tr><td>Gastos</td><td class="expense">${fmt(expense)}</td></tr>
      <tr><td>Balance</td><td><strong>${fmt(balance)}</strong></td></tr>
      <tr><td>Tasa de ahorro</td><td>${savingRate === null ? "— (sin ingresos registrados)" : savingRate + " %"}</td></tr>
      <tr><td>Saldo en cuentas</td><td>${fmt(accountsTotalCents())}</td></tr>
      <tr><td>Deudas pendientes</td><td class="expense">${fmt(debtsTotalCents())}</td></tr>
      <tr><td>Ahorrado en metas</td><td>${fmt(goalsSavedCents())}</td></tr>
    </table>
    <p class="note">${balance >= 0
      ? "Este mes vas en positivo. La constancia manda: sigue apuntando cada gasto."
      : "Este mes gastas más de lo que ingresas según tus registros. Revisa la categoría mayor en el Dashboard."}</p>`;

  const rows = lastMonths(6).map((k) => {
    const list = monthMovements(k);
    const inc = sumType(list, "ingreso"), exp = sumType(list, "gasto");
    return `<tr><td>${escapeHtml(monthLabel(k))}</td><td class="income">${fmt(inc)}</td>
      <td class="expense">${fmt(exp)}</td><td><strong>${fmt(inc - exp)}</strong></td></tr>`;
  }).join("");
  $("historyReview").innerHTML = `<table>
    <tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Balance</th></tr>${rows}</table>`;
}

/* ---------- Validación integral de saldos (Fase 2, Módulo 6) ----------
   Auditoría de SOLO LECTURA: no muta estado ni localStorage y nunca
   corrige nada. Las cuentas pueden nacer con saldo inicial manual, así
   que saldo registrado − flujo de movimientos/transferencias se informa
   como «saldo inicial manual / diferencia explicable», no como error. */
function auditBalances(s, today) {
  s = s || state; today = today || todayIso();
  const passed = [], warnings = [], errors = [];
  const accounts = s.accounts || [], movements = s.movements || [], transfers = s.transfers || [];
  const categories = s.categories || [], debts = s.debts || [], goals = s.goals || [];
  const accIds = new Set(accounts.map((a) => a.id));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const validDate = isValidIsoDate;
  const badAmount = (v) => !Number.isFinite(v) || !Number.isInteger(v) || v <= 0;

  /* IDs duplicados en cada colección */
  [["cuentas", accounts], ["movimientos", movements], ["transferencias", transfers], ["categorías", categories]]
    .forEach(([label, list]) => {
      const seen = new Set(), dup = new Set();
      list.forEach((x) => { if (seen.has(x.id)) dup.add(x.id); seen.add(x.id); });
      if (dup.size) errors.push(`Hay ${dup.size} identificador(es) duplicado(s) en ${label}.`);
    });

  /* Movimientos: referencias, importes, fechas, completitud */
  let noAccount = 0, noCategory = 0;
  movements.forEach((m) => {
    const label = `Movimiento «${m.concept || "(sin concepto)"}» (${m.date || "sin fecha"})`;
    if (!m.concept || !String(m.concept).trim()) errors.push(`${label}: falta el concepto.`);
    if (badAmount(m.cents)) errors.push(`${label}: importe no válido (${m.cents}).`);
    if (!validDate(m.date)) errors.push(`${label}: fecha no válida.`);
    else if (m.date > today) warnings.push(`${label}: fecha futura (${m.date}); comprueba que es intencionada.`);
    if (m.accountId && !accIds.has(m.accountId)) errors.push(`${label}: la cuenta indicada ya no existe.`);
    if (!m.accountId) noAccount++;
    if (m.categoryId) {
      const cat = catById.get(m.categoryId);
      if (!cat) errors.push(`${label}: la categoría indicada ya no existe.`);
      else if (cat.kind !== (m.type === "ingreso" ? "income" : "expense"))
        errors.push(`${label}: la categoría «${cat.name}» no es del tipo del movimiento.`);
    } else noCategory++;
  });
  if (noAccount) warnings.push(`${noAccount} movimiento(s) sin cuenta: cuentan en ingresos/gastos, pero no mueven ningún saldo.`);
  if (noCategory) warnings.push(`${noCategory} movimiento(s) sin categoría.`);

  /* Duplicados sospechosos: mismo concepto, importe, fecha y cuenta */
  const dupKey = new Map();
  movements.forEach((m) => {
    const k = [m.type, normName(m.concept), m.cents, m.date, m.accountId || ""].join("|");
    dupKey.set(k, (dupKey.get(k) || 0) + 1);
  });
  const dupGroups = [...dupKey.entries()].filter(([, n]) => n > 1);
  dupGroups.forEach(([k, n]) => {
    const m = movements.find((x) => [x.type, normName(x.concept), x.cents, x.date, x.accountId || ""].join("|") === k);
    warnings.push(`Posible duplicado: «${m.concept}» ${fmt(m.cents)} el ${m.date} aparece ${n} veces. Si fue intencionado, ignora este aviso.`);
  });
  if (!dupGroups.length && movements.length) passed.push("Sin movimientos duplicados sospechosos.");

  /* Transferencias: referencias, importe y efecto neto cero */
  let transferNet = 0;
  transfers.forEach((t) => {
    const label = `Transferencia «${t.concept || "(sin concepto)"}» (${t.date || "sin fecha"})`;
    if (badAmount(t.cents)) errors.push(`${label}: importe no válido (${t.cents}).`);
    if (!validDate(t.date)) errors.push(`${label}: fecha no válida.`);
    else if (t.date > today) warnings.push(`${label}: fecha futura (${t.date}).`);
    if (!accIds.has(t.fromAccountId)) errors.push(`${label}: la cuenta de origen ya no existe.`);
    if (!accIds.has(t.toAccountId)) errors.push(`${label}: la cuenta de destino ya no existe.`);
    if (t.fromAccountId && t.fromAccountId === t.toAccountId) errors.push(`${label}: origen y destino son la misma cuenta.`);
    if (accIds.has(t.fromAccountId) && accIds.has(t.toAccountId) && t.fromAccountId !== t.toAccountId && !badAmount(t.cents))
      transferNet += -t.cents + t.cents;
  });
  if (transfers.length && transferNet === 0 &&
      !errors.some((e) => e.startsWith("Transferencia")))
    passed.push(`Las ${transfers.length} transferencia(s) descuentan de origen y suman a destino: efecto neto entre cuentas 0,00 €.`);

  /* Por cuenta: saldo registrado vs flujo reconstruido */
  const accountRows = accounts.map((a) => {
    let flow = 0;
    movements.forEach((m) => { if (m.accountId === a.id && !badAmount(m.cents)) flow += m.type === "ingreso" ? m.cents : -m.cents; });
    transfers.forEach((t) => {
      if (badAmount(t.cents)) return;
      if (t.fromAccountId === a.id) flow -= t.cents;
      if (t.toAccountId === a.id) flow += t.cents;
    });
    goals.forEach((g) => (g.ops || []).forEach((o) => {
      if (o.accountId === a.id && !badAmount(o.cents))
        flow += o.type === "aporte" ? -o.cents : o.cents;
    }));
    const impliedInitial = a.cents - flow;
    if (!Number.isFinite(a.cents) || !Number.isInteger(a.cents))
      errors.push(`Cuenta «${a.name}»: saldo no válido (${a.cents}).`);
    if (a.cents < 0) warnings.push(`Cuenta «${a.name}» en negativo (${fmt(a.cents)}). Puede ser real; solo es un aviso.`);
    if (impliedInitial !== 0)
      warnings.push(`Cuenta «${a.name}»: saldo ${fmt(a.cents)}; movimientos, transferencias y objetivos explican ${fmt(flow)}. La diferencia de ${fmt(impliedInitial)} es el saldo inicial manual / diferencia explicable con el que nació la cuenta, no un error.`);
    else passed.push(`Cuenta «${a.name}»: saldo ${fmt(a.cents)} explicado por completo por sus movimientos y transferencias.`);
    return { id: a.id, name: a.name, balanceCents: a.cents, flowCents: flow, impliedInitialCents: impliedInitial };
  });
  if (!accounts.length) warnings.push("Todavía no hay cuentas: crea una para que los movimientos muevan saldos.");

  /* Coherencia de totales del panel e historial */
  const accountsTotal = accounts.reduce((sum, a) => sum + (Number.isFinite(a.cents) ? a.cents : 0), 0);
  const goalsSaved = goals.reduce((sum, g) => sum + (g.savedCents || 0), 0);
  const debtsTotal = debts.reduce((sum, d) => sum + (d.cents || 0), 0);
  const netWorth = accountsTotal + goalsSaved - debtsTotal;
  passed.push(`Saldo total de cuentas ${fmt(accountsTotal)} = suma de los saldos de cada cuenta.`);
  passed.push(`Patrimonio neto ${fmt(netWorth)} = cuentas ${fmt(accountsTotal)} + metas ${fmt(goalsSaved)} − deudas ${fmt(debtsTotal)}.`);
  const key = today.slice(0, 7);
  const month = movements.filter((m) => validDate(m.date) && m.date.slice(0, 7) === key && !badAmount(m.cents));
  const monthIncome = month.filter((m) => m.type === "ingreso").reduce((sum, m) => sum + m.cents, 0);
  const monthExpense = month.filter((m) => m.type === "gasto").reduce((sum, m) => sum + m.cents, 0);
  passed.push(`Mes actual: ingresos ${fmt(monthIncome)} y gastos ${fmt(monthExpense)} coinciden con la suma de movimientos del mes; las transferencias no cuentan como ingreso ni gasto.`);
  goals.forEach((g) => {
    if (g.savedCents > g.targetCents) warnings.push(`Objetivo «${g.name}»: acumulado (${fmt(g.savedCents)}) supera el objetivo (${fmt(g.targetCents)}).`);
    (g.ops || []).forEach((o) => {
      if (badAmount(o.cents)) errors.push(`Objetivo «${g.name}»: operación con importe no válido.`);
      if (!validDate(o.date)) errors.push(`Objetivo «${g.name}»: operación con fecha no válida.`);
      if (o.accountId && !accIds.has(o.accountId)) errors.push(`Objetivo «${g.name}»: una operación usa una cuenta que ya no existe.`);
    });
  });
  if (goals.length) passed.push(`Objetivos: ${fmt(goalsSaved)} acumulados fuera de las cuentas; aportaciones y retiradas no cuentan como gasto ni ingreso.`);
  debts.forEach((d) => { if (badAmount(d.cents)) errors.push(`Deuda «${d.name}»: importe no válido.`); });

  return { passed, warnings, errors, accounts: accountRows,
    totals: { accountsTotal, goalsSaved, debtsTotal, netWorth, monthIncome, monthExpense, transferNet } };
}
function renderAudit() {
  const r = auditBalances();
  const list = (items, cls, icon) => items.length
    ? `<ul class="audit-list ${cls}">${items.map((x) => `<li>${icon} ${escapeHtml(x)}</li>`).join("")}</ul>` : "";
  const rows = r.accounts.length ? `<table class="audit-table">
      <tr><th>Cuenta</th><th>Saldo</th><th>Flujo registrado</th><th>Saldo inicial explicable</th></tr>
      ${r.accounts.map((a) => `<tr><td>${escapeHtml(a.name)}</td><td>${fmt(a.balanceCents)}</td><td>${fmt(a.flowCents)}</td><td>${fmt(a.impliedInitialCents)}</td></tr>`).join("")}
    </table>` : "";
  $("auditReport").innerHTML = `
    <p class="audit-summary"><strong>${r.passed.length}</strong> comprobación(es) superada(s) ·
      <strong>${r.warnings.length}</strong> advertencia(s) · <strong>${r.errors.length}</strong> error(es)</p>
    ${rows}
    ${r.errors.length ? `<h4 class="audit-head error">Errores</h4>${list(r.errors, "error", "✕")}` : ""}
    ${r.warnings.length ? `<h4 class="audit-head warning">Advertencias</h4>${list(r.warnings, "warning", "⚠")}` : ""}
    <h4 class="audit-head ok">Comprobaciones superadas</h4>${list(r.passed, "ok", "✓")}
    <p class="note">Esta auditoría es de solo lectura: no ha modificado ningún dato ni saldo, y no corrige nada automáticamente.
    ${r.errors.length ? "Si quieres reparar un error, edita o elimina la operación indicada desde Movimientos; antes de hacerlo verás el detalle y podrás deshacer." : "No hace falta ninguna reparación."}</p>`;
}

/* Ajusta el saldo de la cuenta de un movimiento (signo +1 aplica, -1 deshace) */
function adjustAccount(m, sign) {
  const acc = state.accounts.find((a) => a.id === m.accountId);
  if (acc) acc.cents += sign * (m.type === "ingreso" ? m.cents : -m.cents);
}


/* Borrado y restauración exactos (Fase 2, Módulo 4): deshacer devuelve
   el registro en su posición y los saldos como estaban. */
function removeMovement(id) {
  const index = state.movements.findIndex((x) => x.id === id);
  if (index < 0) return null;
  const [record] = state.movements.splice(index, 1);
  adjustAccount(record, -1);
  return { record, index };
}
function restoreMovement(removed) {
  if (!removed || state.movements.some((x) => x.id === removed.record.id)) return false;
  state.movements.splice(Math.min(removed.index, state.movements.length), 0, removed.record);
  adjustAccount(removed.record, 1);
  return true;
}
function editMovementRecord(m, data) {
  adjustAccount(m, -1); Object.assign(m, data); adjustAccount(m, 1);
}
function removeTransfer(id) {
  const index = state.transfers.findIndex((x) => x.id === id);
  if (index < 0) return null;
  const [record] = state.transfers.splice(index, 1);
  adjustTransfer(record, -1);
  return { record, index };
}
function restoreTransfer(removed) {
  if (!removed || state.transfers.some((x) => x.id === removed.record.id)) return false;
  state.transfers.splice(Math.min(removed.index, state.transfers.length), 0, removed.record);
  adjustTransfer(removed.record, 1);
  return true;
}
function editTransferRecord(t, data) {
  adjustTransfer(t, -1); Object.assign(t, data); adjustTransfer(t, 1);
}

/* ---------- Transferencias entre cuentas (Fase 2, Módulo 2) ----------
   Colección propia: NO son ingresos ni gastos, así dashboard, gráfico,
   presupuestos y revisión las ignoran sin tocar sus cálculos. */
function adjustTransfer(t, sign) {
  const from = state.accounts.find((a) => a.id === t.fromAccountId);
  const to = state.accounts.find((a) => a.id === t.toAccountId);
  if (from) from.cents -= sign * t.cents;
  if (to) to.cents += sign * t.cents;
}
function validateTransfer(data) {
  if (!data.cents || data.cents <= 0) return "El importe debe ser mayor que 0";
  if (!data.fromAccountId || !data.toAccountId) return "Elige cuenta de origen y de destino";
  if (data.fromAccountId === data.toAccountId) return "La cuenta de origen y la de destino no pueden ser la misma";
  if (!state.accounts.some((a) => a.id === data.fromAccountId) ||
      !state.accounts.some((a) => a.id === data.toAccountId)) return "Una de las cuentas ya no existe";
  return null;
}
function transferItem(t, withActions) {
  const actions = withActions
    ? `<span class="item-actions">
         <button class="btn ghost small" type="button" data-edit-transfer="${t.id}">Editar</button>
         <button class="btn ghost small" type="button" data-delete-transfer="${t.id}">Borrar</button>
       </span>` : "";
  return `<div class="item transfer-item">
    <div><strong><span class="transfer-icon" aria-hidden="true">⇄</span> ${escapeHtml(t.concept)}</strong>
    <small>Transferencia ${escapeHtml(accountName(t.fromAccountId))} → ${escapeHtml(accountName(t.toAccountId))} · ${escapeHtml(t.date)}</small></div>
    <span class="amount transfer">${fmt(t.cents)}</span>${actions}
  </div>`;
}
/* Historial unificado: movimientos + transferencias por fecha */
function historyItems(withActions) {
  const items = [
    ...state.movements.map((m) => ({ kind: m.type, date: m.date, cents: m.cents, concept: m.concept,
      categoryId: m.categoryId || "", accountIds: m.accountId ? [m.accountId] : [], html: movementItem(m, withActions) })),
    ...state.transfers.map((t) => ({ kind: "transferencia", date: t.date, cents: t.cents, concept: t.concept,
      categoryId: null, accountIds: [t.fromAccountId, t.toAccountId], html: transferItem(t, withActions) })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return items;
}

/* ---------- Buscador y filtros (Fase 2, Módulo 3) ----------
   Solo vista: nunca modifican estado ni saldos, no se guardan. */
function normalizeText(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function applyFilters(items, f) {
  const q = normalizeText(f.search).trim();
  return items.filter((x) => {
    if (q && !normalizeText(x.concept).includes(q)) return false;
    if (f.type && x.kind !== f.type) return false;
    if (f.categoryId !== "__all" && x.categoryId !== f.categoryId) return false;
    if (f.accountId === "" && x.accountIds.length !== 0) return false;
    if (f.accountId !== "__all" && f.accountId !== "" && !x.accountIds.includes(f.accountId)) return false;
    if (f.from && x.date < f.from) return false;
    if (f.to && x.date > f.to) return false;
    if (f.minCents !== null && x.cents < f.minCents) return false;
    if (f.maxCents !== null && x.cents > f.maxCents) return false;
    return true;
  });
}
function filterTotals(items) {
  const t = { count: items.length, income: 0, expense: 0, transfers: 0, transferCents: 0 };
  items.forEach((x) => {
    if (x.kind === "ingreso") t.income += x.cents;
    else if (x.kind === "gasto") t.expense += x.cents;
    else { t.transfers += 1; t.transferCents += x.cents; }
  });
  t.net = t.income - t.expense;
  return t;
}
function currentFilters() {
  const min = $("filterMin").value, max = $("filterMax").value;
  return {
    search: $("filterSearch").value, type: $("filterType").value,
    categoryId: $("filterCategory").value, accountId: $("filterAccount").value,
    from: $("filterFrom").value, to: $("filterTo").value,
    minCents: min === "" ? null : toCents(min),
    maxCents: max === "" ? null : toCents(max),
  };
}
function filtersActive(f) {
  return !!(f.search.trim() || f.type || f.categoryId !== "__all" || f.accountId !== "__all" ||
    f.from || f.to || f.minCents !== null || f.maxCents !== null);
}
function renderHistory() {
  const all = historyItems(true);
  const f = currentFilters();
  const shown = applyFilters(all, f);
  const t = filterTotals(shown);
  $("filterSummary").innerHTML = all.length === 0 ? "" :
    `<strong>${t.count}</strong> de ${all.length} · Ingresos <span class="income">${fmt(t.income)}</span>` +
    ` · Gastos <span class="expense">${fmt(t.expense)}</span> · Neto <strong>${fmt(t.net)}</strong>` +
    (t.transfers ? ` · Transferencias ${t.transfers} (${fmt(t.transferCents)})` : "");
  $("movementList").innerHTML = shown.length ? shown.map((x) => x.html).join("")
    : all.length === 0 ? emptyMsg("Sin movimientos. Registra tu primer ingreso o gasto arriba.")
    : emptyMsg("Ningún movimiento coincide con la búsqueda o los filtros. Prueba a limpiarlos.");
}
function fillFilterSelects() {
  const cat = $("filterCategory"), curCat = cat.value;
  cat.innerHTML = '<option value="__all">Todas</option><option value="">Sin categoría</option>' +
    state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${c.kind === "income" ? "ingreso" : "gasto"})</option>`).join("");
  if ([...cat.options].some((o) => o.value === curCat)) cat.value = curCat;
  const acc = $("filterAccount"), curAcc = acc.value;
  acc.innerHTML = '<option value="__all">Todas</option><option value="">Sin cuenta</option>' +
    state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join("");
  if ([...acc.options].some((o) => o.value === curAcc)) acc.value = curAcc;
}


/* ---------- Historial detallado (Fase 2, Módulo 5) ----------
   Solo consulta: nunca modifica estado ni saldos. */
let detailPeriod = "mes";
let detailAnchor = null; /* fecha ISO dentro del periodo; null = hoy */
function isoToDate(iso) { const [y,m,d]=iso.split("-").map(Number); return new Date(y,m-1,d); }
function dateToIso(dt) {
  const p=(n)=>String(n).padStart(2,"0");
  return dt.getFullYear()+"-"+p(dt.getMonth()+1)+"-"+p(dt.getDate());
}
function periodRange(kind, anchorIso) {
  const a = isoToDate(anchorIso);
  if (kind === "dia") return { from: anchorIso, to: anchorIso };
  if (kind === "semana") {
    const dow = (a.getDay() + 6) % 7; /* lunes = 0 */
    const mon = new Date(a); mon.setDate(a.getDate() - dow);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    return { from: dateToIso(mon), to: dateToIso(sun) };
  }
  if (kind === "ano") return { from: a.getFullYear()+"-01-01", to: a.getFullYear()+"-12-31" };
  const first = new Date(a.getFullYear(), a.getMonth(), 1);
  const last = new Date(a.getFullYear(), a.getMonth() + 1, 0);
  return { from: dateToIso(first), to: dateToIso(last) };
}
function shiftAnchor(kind, anchorIso, dir) {
  const a = isoToDate(anchorIso);
  if (kind === "dia") a.setDate(a.getDate() + dir);
  else if (kind === "semana") a.setDate(a.getDate() + 7 * dir);
  else if (kind === "ano") a.setFullYear(a.getFullYear() + dir);
  else a.setMonth(a.getMonth() + dir);
  return dateToIso(a);
}
function periodLabel(kind, range) {
  const f = (iso, opts) => isoToDate(iso).toLocaleDateString("es-ES", opts);
  if (kind === "dia") return f(range.from, { weekday:"long", day:"numeric", month:"long", year:"numeric" });
  if (kind === "semana") return f(range.from,{day:"numeric",month:"short"}) + " – " + f(range.to,{day:"numeric",month:"short",year:"numeric"});
  if (kind === "ano") return range.from.slice(0,4);
  return f(range.from, { month:"long", year:"numeric" });
}
/* Efecto de una operación sobre una cuenta (o sobre el total si accountId="__all") */
function opEffect(op, accountId) {
  if (op.kind === "transferencia") {
    if (accountId === "__all") return 0;
    let e = 0;
    if (op.fromAccountId === accountId) e -= op.cents;
    if (op.toAccountId === accountId) e += op.cents;
    return e;
  }
  if (accountId !== "__all" && op.accountId !== accountId) return 0;
  if (accountId === "__all" && !op.accountId) return 0;
  return op.kind === "ingreso" ? op.cents : -op.cents;
}
function allOps() {
  return [
    ...state.movements.map((m,i)=>({ id:m.id, kind:m.type, date:m.date, cents:m.cents, concept:m.concept,
      categoryId:m.categoryId||"", accountId:m.accountId||"", seq:i })),
    ...state.transfers.map((t,i)=>({ id:t.id, kind:"transferencia", date:t.date, cents:t.cents, concept:t.concept,
      categoryId:null, accountId:"", fromAccountId:t.fromAccountId, toAccountId:t.toAccountId, seq:100000+i })),
  ].sort((a,b)=> a.date.localeCompare(b.date) || a.seq-b.seq);
}
/* Saldo tras cada operación, reconstruido desde el saldo actual hacia atrás */
function withRunningBalance(opsAsc, accountId, currentCents) {
  let bal = currentCents;
  const out = new Array(opsAsc.length);
  for (let i = opsAsc.length - 1; i >= 0; i--) {
    out[i] = { ...opsAsc[i], balanceAfter: bal };
    bal -= opEffect(opsAsc[i], accountId);
  }
  return out;
}
function detailOps(range, f) {
  const accountId = f.accountId;
  const current = accountId === "__all"
    ? state.accounts.reduce((s,a)=>s+a.cents,0)
    : (state.accounts.find((a)=>a.id===accountId)||{cents:0}).cents;
  const withBal = withRunningBalance(allOps(), accountId, current);
  return withBal.filter((op) => {
    if (op.date < range.from || op.date > range.to) return false;
    if (f.type && op.kind !== f.type) return false;
    if (f.categoryId !== "__all" && op.categoryId !== f.categoryId) return false;
    if (accountId !== "__all" && opEffect(op, accountId) === 0 &&
        !(op.kind!=="transferencia" && op.accountId===accountId)) return false;
    return true;
  }).reverse(); /* más reciente primero */
}
function dayLabel(iso) {
  const today = todayIso();
  const y = isoToDate(today); y.setDate(y.getDate()-1);
  if (iso === today) return "Hoy";
  if (iso === dateToIso(y)) return "Ayer";
  return isoToDate(iso).toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
}
function renderDetail() {
  if (!detailAnchor) detailAnchor = todayIso();
  const range = periodRange(detailPeriod, detailAnchor);
  document.querySelectorAll("[data-period]").forEach((b)=>
    b.classList.toggle("active-period", b.dataset.period === detailPeriod));
  $("periodLabel").textContent = periodLabel(detailPeriod, range);
  const f = { type:$("detailType").value, categoryId:$("detailCategory").value, accountId:$("detailAccount").value };
  const ops = detailOps(range, f);
  lastDetailOps = ops;
  const t = filterTotals(ops.map((o)=>({kind:o.kind,cents:o.cents})));
  $("detailSummary").innerHTML =
    `Ingresos <span class="income">${fmt(t.income)}</span> · Gastos <span class="expense">${fmt(t.expense)}</span>` +
    ` · Balance <strong>${fmt(t.net)}</strong>` +
    (t.transfers ? ` · Transferencias ${t.transfers} (${fmt(t.transferCents)})` : "");
  $("detailBalanceNote").textContent = state.accounts.length
    ? "El saldo tras cada operación se reconstruye desde tu saldo actual hacia atrás; si una cuenta empezó con un saldo manual, ese punto de partida es el que tú escribiste."
    : "Sin cuentas no hay saldo que reconstruir: crea una en Cuentas.";
  if (!ops.length) {
    $("detailList").innerHTML = emptyMsg("Sin operaciones en este periodo con estos filtros.");
    return;
  }
  let html = "", lastDay = "";
  ops.forEach((op) => {
    if (op.date !== lastDay) { lastDay = op.date; html += `<h4 class="day-head">${escapeHtml(dayLabel(op.date))}</h4>`; }
    const sign = op.kind==="ingreso" ? "+" : op.kind==="gasto" ? "−" : "";
    const cls = op.kind==="ingreso" ? "income" : op.kind==="gasto" ? "expense" : "transfer";
    const sub = op.kind==="transferencia"
      ? `Transferencia ${escapeHtml(accountName(op.fromAccountId))} → ${escapeHtml(accountName(op.toAccountId))}`
      : `${escapeHtml(categoryName(op.categoryId))} · ${escapeHtml(accountName(op.accountId))}`;
    html += `<button class="item detail-item" type="button" data-detail="${op.kind}:${op.id}">
      <span><strong>${op.kind==="transferencia" ? '<span class="transfer-icon" aria-hidden="true">⇄</span> ' : ""}${escapeHtml(op.concept)}</strong>
      <small>${sub}</small>
      <small>Saldo después: ${fmt(op.balanceAfter)}</small></span>
      <span class="amount ${cls}">${sign}${fmt(op.cents)}</span>
    </button>`;
  });
  $("detailList").innerHTML = html;
}
/* Exportación CSV del historial detallado visible (Fase 2, Módulo 7):
   separador ; y decimal con coma para Excel en español, BOM UTF-8.
   Solo lectura: genera el archivo en el navegador, no envía nada. */
let lastDetailOps = [];
function csvCell(v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }
function csvEuros(cents) { return (cents / 100).toFixed(2).replace(".", ","); }
function buildHistoryCsv(ops) {
  const head = ["Fecha", "Tipo", "Concepto", "Categoría", "Cuenta", "Cuenta destino", "Importe (EUR)", "Saldo después (EUR)"];
  const rows = [...ops].reverse().map((op) => [ /* cronológico ascendente en el archivo */
    op.date,
    op.kind === "ingreso" ? "Ingreso" : op.kind === "gasto" ? "Gasto" : "Transferencia",
    op.concept,
    op.kind === "transferencia" ? "" : categoryName(op.categoryId),
    op.kind === "transferencia" ? accountName(op.fromAccountId) : accountName(op.accountId),
    op.kind === "transferencia" ? accountName(op.toAccountId) : "",
    csvEuros(op.kind === "gasto" ? -op.cents : op.cents),
    csvEuros(op.balanceAfter),
  ].map(csvCell).join(";"));
  return "\uFEFF" + [head.map(csvCell).join(";"), ...rows].join("\r\n") + "\r\n";
}
function fillDetailSelects() {
  const cat=$("detailCategory"), curCat=cat.value;
  cat.innerHTML='<option value="__all">Todas</option><option value="">Sin categoría</option>'+
    state.categories.map((c)=>`<option value="${c.id}">${escapeHtml(c.name)} (${c.kind==="income"?"ingreso":"gasto"})</option>`).join("");
  if ([...cat.options].some((o)=>o.value===curCat)) cat.value=curCat;
  const acc=$("detailAccount"), curAcc=acc.value;
  acc.innerHTML='<option value="__all">Todas (saldo total)</option>'+
    state.accounts.map((a)=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join("");
  if ([...acc.options].some((o)=>o.value===curAcc)) acc.value=curAcc;
}
document.querySelectorAll("[data-period]").forEach((b)=>b.addEventListener("click",()=>{
  detailPeriod=b.dataset.period; renderDetail();
}));
$("periodPrev").addEventListener("click",()=>{ detailAnchor=shiftAnchor(detailPeriod,detailAnchor||todayIso(),-1); renderDetail(); });
$("periodNext").addEventListener("click",()=>{ detailAnchor=shiftAnchor(detailPeriod,detailAnchor||todayIso(),1); renderDetail(); });
$("periodToday").addEventListener("click",()=>{ detailAnchor=todayIso(); renderDetail(); });
["detailType","detailCategory","detailAccount"].forEach((id)=>{
  $(id).addEventListener("input",renderDetail); $(id).addEventListener("change",renderDetail);
});
$("detailList").addEventListener("click",(e)=>{
  const btn=e.target.closest("[data-detail]"); if(!btn) return;
  const [kind,id]=btn.dataset.detail.split(":");
  let rows="";
  if (kind==="transferencia") {
    const t=state.transfers.find((x)=>x.id===id); if(!t) return;
    rows=`<p><strong>${escapeHtml(t.concept)}</strong></p>
      <p>Tipo: Transferencia</p><p>Importe: ${fmt(t.cents)}</p><p>Fecha: ${escapeHtml(t.date)}</p>
      <p>Origen: ${escapeHtml(accountName(t.fromAccountId))}</p><p>Destino: ${escapeHtml(accountName(t.toAccountId))}</p>`;
  } else {
    const m=state.movements.find((x)=>x.id===id); if(!m) return;
    rows=`<p><strong>${escapeHtml(m.concept)}</strong></p>
      <p>Tipo: ${m.type==="ingreso"?"Ingreso":"Gasto"}</p><p>Importe: ${fmt(m.cents)}</p><p>Fecha: ${escapeHtml(m.date)}</p>
      <p>Cuenta: ${escapeHtml(accountName(m.accountId))}</p><p>Categoría: ${escapeHtml(categoryName(m.categoryId))}</p>`;
  }
  $("detailBody").innerHTML=rows;
  const dlg=$("detailDialog");
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open","");
});
$("detailClose").addEventListener("click",()=>{ const d=$("detailDialog"); if(d.close) d.close(); else d.removeAttribute("open"); });
$("detailCsvBtn").addEventListener("click", () => {
  if (!lastDetailOps.length) { toast("No hay operaciones en este periodo para exportar"); return; }
  const blob = new Blob([buildHistoryCsv(lastDetailOps)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "pereira-finance-historial.csv"; a.click();
  URL.revokeObjectURL(url);
  toast("Historial exportado a CSV");
});

["filterSearch", "filterType", "filterCategory", "filterAccount", "filterFrom", "filterTo", "filterMin", "filterMax"]
  .forEach((id) => { $(id).addEventListener("input", renderHistory); $(id).addEventListener("change", renderHistory); });
$("filterClear").addEventListener("click", () => {
  $("filterSearch").value = ""; $("filterType").value = "";
  $("filterCategory").value = "__all"; $("filterAccount").value = "__all";
  $("filterFrom").value = ""; $("filterTo").value = "";
  $("filterMin").value = ""; $("filterMax").value = "";
  renderHistory();
});

/* ---------- Formularios (crear / editar / borrar) ---------- */
$("movementForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!beginSubmit(e.target)) return;
  const cents = toCents($("movementAmount").value);
  if (!cents || cents <= 0) { toast("Importe no válido: debe ser mayor que 0"); return; }
  if (!$("movementConcept").value.trim()) { toast("Escribe un concepto"); return; }
  const data = {
    type: $("movementType").value,
    concept: $("movementConcept").value.trim(),
    categoryId: $("movementCategory").value,
    accountId: $("movementAccount").value,
    cents, date: $("movementDate").value,
  };
  const editId = $("movementId").value;
  if (editId) {
    const m = state.movements.find((x) => x.id === editId);
    if (m) editMovementRecord(m, data); /* revierte lo anterior y aplica lo nuevo */
    toast("Movimiento actualizado");
  } else {
    const m = { id: uid(), ...data };
    state.movements.push(m);
    adjustAccount(m, 1);
    toast("Movimiento guardado");
  }
  saveState(); resetMovementForm(); render();
});
function resetMovementForm() {
  $("movementForm").reset();
  $("movementId").value = "";
  $("movementDate").value = todayIso();
$("transferDate").value = todayIso();
$("goalOpDate").value = todayIso();
  $("movementFormTitle").textContent = "Nuevo movimiento";
  $("movementCancelEdit").hidden = true;
}
$("movementCancelEdit").addEventListener("click", resetMovementForm);
$("movementType").addEventListener("change", () => {
  fillCategorySelect($("movementCategory"), $("movementType").value === "ingreso" ? "income" : "expense", true);
});

$("accountForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.accounts.push({ id: uid(), name: $("accountName").value.trim(), cents: toCents($("accountBalance").value) });
  saveState(); e.target.reset(); render(); toast("Cuenta añadida");
});
$("budgetForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const categoryId = $("budgetCategory").value;
  const limitCents = toCents($("budgetLimit").value);
  const existing = state.budgets.find((b) => (b.categoryId || "") === categoryId);
  if (existing) existing.limitCents = limitCents;
  else state.budgets.push({ id: uid(), categoryId, limitCents });
  saveState(); e.target.reset(); render(); toast("Presupuesto guardado");
});
$("paymentForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.payments.push({
    id: uid(), name: $("paymentName").value.trim(),
    cents: toCents($("paymentAmount").value),
    day: Math.min(31, Math.max(1, Number($("paymentDay").value))),
  });
  saveState(); e.target.reset(); render(); toast("Pago añadido");
});
$("debtForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.debts.push({ id: uid(), name: $("debtName").value.trim(), cents: toCents($("debtAmount").value) });
  saveState(); e.target.reset(); render(); toast("Deuda registrada");
});
/* Objetivos: crear/editar, plantillas, operaciones, emergencia (Fase 3.2) */
function resetGoalForm() {
  $("goalForm").reset(); $("goalId").value = ""; $("goalKind").value = "personal";
  $("goalSaved").value = 0; $("goalFormTitle").textContent = "Nuevo objetivo";
  $("goalSubmit").textContent = "Crear objetivo"; $("goalCancelEdit").hidden = true;
}
$("goalCancelEdit").addEventListener("click", resetGoalForm);
$("goalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!beginSubmit(e.target)) return;
  const name = $("goalName").value.trim();
  const targetCents = toCents($("goalTarget").value);
  if (!name) { toast("Escribe un nombre para el objetivo"); return; }
  if (!targetCents || targetCents <= 0) { toast("El importe objetivo debe ser mayor que 0"); return; }
  const deadline = $("goalDeadline").value;
  if (deadline && !isValidIsoDate(deadline)) { toast("Fecha límite no válida"); return; }
  const editId = $("goalId").value;
  if (editId) {
    const g = state.goals.find((x) => x.id === editId);
    if (!g) { toast("Ese objetivo ya no existe"); return; }
    g.name = name; g.description = $("goalDescription").value.trim();
    g.targetCents = targetCents; g.deadline = deadline || "";
    /* El acumulado solo cambia con aportaciones/retiradas, no editando. */
    toast("Objetivo actualizado");
  } else {
    state.goals.push({ id: uid(), name, description: $("goalDescription").value.trim(),
      targetCents, savedCents: Math.max(0, toCents($("goalSaved").value) || 0),
      deadline: deadline || "", kind: $("goalKind").value || "personal", ops: [] });
    toast("Objetivo creado");
  }
  saveState(); resetGoalForm(); render();
});
function resetGoalOpForm() {
  $("goalOpForm").reset(); $("goalOpId").value = "";
  $("goalOpDate").value = todayIso();
  $("goalOpSubmit").textContent = "Registrar operación";
  $("goalOpCancelEdit").hidden = true;
}
$("goalOpCancelEdit").addEventListener("click", resetGoalOpForm);
$("goalOpForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!beginSubmit(e.target)) return;
  const goalId = $("goalOpGoal").value;
  const data = { type: $("goalOpType").value, accountId: $("goalOpAccount").value,
    cents: toCents($("goalOpAmount").value), date: $("goalOpDate").value || todayIso() };
  const editRef = $("goalOpId").value;
  const res = editRef
    ? editGoalOp(editRef.split("|")[0], editRef.split("|")[1], data)
    : addGoalOp(goalId, data);
  if (res.error) { toast(res.error); return; }
  const acc = state.accounts.find((a) => a.id === data.accountId);
  saveState(); resetGoalOpForm(); render();
  toast(data.type === "aporte" ? "Aportación registrada" : "Retirada registrada");
  if (acc && acc.cents < 0) toast("Aviso: «" + acc.name + "» ha quedado en negativo (" + fmt(acc.cents) + ")");
});
$("emergencyForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.emergencyEssentialsCents = Math.max(0, toCents($("emergencyEssentials").value) || 0);
  saveState(); render();
  toast(state.emergencyEssentialsCents > 0 ? "Gastos esenciales guardados" : "Gastos esenciales borrados");
});
document.addEventListener("click", (e) => {
  const t = e.target;
  const tpl = t.getAttribute("data-goal-template");
  if (tpl) {
    const names = { vivienda: "Mi futura vivienda", emergencia: "Fondo de emergencia familiar", personal: "" };
    resetGoalForm();
    $("goalKind").value = tpl;
    $("goalName").value = names[tpl] || "";
    $("goalForm").scrollIntoView({ behavior: "smooth", block: "start" });
    $(tpl === "personal" ? "goalName" : "goalTarget").focus();
    toast("Plantilla lista: pon tú el importe y el plazo");
    return;
  }
  const focusId = t.getAttribute("data-goal-op-focus");
  if (focusId) {
    resetGoalOpForm(); render();
    $("goalOpGoal").value = focusId;
    $("goalOpForm").scrollIntoView({ behavior: "smooth", block: "start" });
    $("goalOpAmount").focus();
    return;
  }
  const editGoalId = t.getAttribute("data-edit-goal");
  if (editGoalId) {
    const g = state.goals.find((x) => x.id === editGoalId); if (!g) return;
    $("goalId").value = g.id; $("goalKind").value = g.kind || "personal";
    $("goalName").value = g.name; $("goalDescription").value = g.description || "";
    $("goalTarget").value = (g.targetCents / 100).toFixed(2);
    $("goalDeadline").value = g.deadline || "";
    $("goalSaved").value = (g.savedCents / 100).toFixed(2);
    $("goalFormTitle").textContent = "Editar objetivo";
    $("goalSubmit").textContent = "Guardar cambios";
    $("goalCancelEdit").hidden = false;
    $("goalForm").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const delGoalId = t.getAttribute("data-delete-goal");
  if (delGoalId) {
    const g = state.goals.find((x) => x.id === delGoalId); if (!g) return;
    const returnAcc = state.accounts.find((a) => a.id === $("goalOpAccount").value) || state.accounts[0];
    if (g.savedCents > 0 && !returnAcc) {
      toast("No se puede eliminar: tiene " + fmt(g.savedCents) + " acumulados y no hay cuenta a la que devolverlos. Crea una cuenta primero.");
      return;
    }
    confirmDelete("¿Eliminar este objetivo?", [
      ["Objetivo", g.name], ["Acumulado", fmt(g.savedCents)],
      ["Destino del dinero", g.savedCents > 0 ? "Vuelve a «" + returnAcc.name + "»" : "Sin dinero acumulado"],
      ["Historial", (g.ops || []).length + " operación(es) se eliminan con el objetivo"],
    ]).then((ok) => {
      if (!ok) return;
      const idx = state.goals.findIndex((x) => x.id === delGoalId);
      if (idx < 0) return;
      const [removed] = state.goals.splice(idx, 1);
      if (removed.savedCents > 0 && returnAcc) returnAcc.cents += removed.savedCents;
      saveState(); render();
      toast("Objetivo eliminado" + (removed.savedCents > 0 ? "; " + fmt(removed.savedCents) + " devueltos a «" + returnAcc.name + "»" : ""), () => {
        if (state.goals.some((x) => x.id === removed.id)) return;
        if (removed.savedCents > 0 && returnAcc) returnAcc.cents -= removed.savedCents;
        state.goals.splice(Math.min(idx, state.goals.length), 0, removed);
        saveState(); render(); toast("Objetivo restaurado");
      });
    });
    return;
  }
  const editOpRef = t.getAttribute("data-edit-goal-op");
  if (editOpRef) {
    const [goalId, opId] = editOpRef.split("|");
    const g = state.goals.find((x) => x.id === goalId);
    const op = g && (g.ops || []).find((o) => o.id === opId);
    if (!op) return;
    resetGoalOpForm(); render();
    $("goalOpId").value = editOpRef;
    $("goalOpGoal").value = goalId; $("goalOpType").value = op.type;
    $("goalOpAccount").value = op.accountId;
    $("goalOpAmount").value = (op.cents / 100).toFixed(2);
    $("goalOpDate").value = op.date;
    $("goalOpSubmit").textContent = "Guardar cambios";
    $("goalOpCancelEdit").hidden = false;
    $("goalOpForm").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const delOpRef = t.getAttribute("data-delete-goal-op");
  if (delOpRef) {
    const [goalId, opId] = delOpRef.split("|");
    const g = state.goals.find((x) => x.id === goalId);
    const op = g && (g.ops || []).find((o) => o.id === opId);
    if (!op) return;
    confirmDelete("¿Eliminar esta operación del objetivo?", [
      ["Objetivo", g.name], ["Tipo", op.type === "aporte" ? "Aportación" : "Retirada"],
      ["Importe", fmt(op.cents)], ["Fecha", op.date], ["Cuenta", accountName(op.accountId)],
    ]).then((ok) => {
      if (!ok) return;
      const removed = removeGoalOp(goalId, opId);
      if (!removed) { toast("Esa operación ya no existe"); return; }
      saveState(); render();
      toast("Operación eliminada; saldos revertidos", () => {
        if (restoreGoalOp(removed)) { saveState(); render(); toast("Operación restaurada"); }
      });
    });
  }
});

/* Acciones de lista (borrar, editar, abonar, aportar) */
document.addEventListener("click", (e) => {
  const t = e.target;
  const del = (attr, key) => {
    const id = t.getAttribute(attr);
    if (id) { state[key] = state[key].filter((x) => x.id !== id); saveState(); render(); toast("Eliminado"); return true; }
    return false;
  };
  const delMovementId = t.getAttribute("data-delete-movement");
  if (delMovementId) {
    const m = state.movements.find((x) => x.id === delMovementId);
    if (!m) return;
    confirmDelete("¿Eliminar este " + m.type + "?", [
      ["Concepto", m.concept], ["Importe", fmt(m.cents)], ["Fecha", m.date],
      ["Cuenta", accountName(m.accountId)], ["Categoría", categoryName(m.categoryId)],
    ]).then((ok) => {
      if (!ok) return;
      const removed = removeMovement(delMovementId);
      if (!removed) { toast("Ese movimiento ya no existe"); return; }
      saveState(); render();
      toast("Movimiento eliminado", () => {
        if (restoreMovement(removed)) { saveState(); render(); toast("Movimiento restaurado"); }
      });
    });
    return;
  }
  const delAccountId = t.getAttribute("data-delete-account");
  if (delAccountId) {
    const acc = state.accounts.find((x) => x.id === delAccountId);
    if (!acc) return;
    const usedMov = state.movements.filter((m) => m.accountId === delAccountId).length;
    const usedTr = state.transfers.filter((x) => x.fromAccountId === delAccountId || x.toAccountId === delAccountId).length;
    if (usedMov || usedTr) {
      toast("No se puede borrar «" + acc.name + "»: tiene " + usedMov + " movimiento(s) y " + usedTr +
        " transferencia(s). Edítalos o bórralos primero para no perder registros.");
      return;
    }
    if (!confirm("¿Borrar la cuenta «" + acc.name + "» con saldo " + fmt(acc.cents) + "?")) return;
    state.accounts = state.accounts.filter((x) => x.id !== delAccountId);
    saveState(); render(); toast("Cuenta eliminada");
    return;
  }
  if (del("data-delete-budget", "budgets")) return;
  if (del("data-delete-payment", "payments")) return;
  if (del("data-delete-debt", "debts")) return;

  const editId = t.getAttribute("data-edit-movement");
  if (editId) {
    const m = state.movements.find((x) => x.id === editId);
    if (!m) return;
    $("movementId").value = m.id;
    $("movementType").value = m.type;
    $("movementConcept").value = m.concept;
    $("movementType").value = m.type;
    fillCategorySelect($("movementCategory"), m.type === "ingreso" ? "income" : "expense", true);
    $("movementCategory").value = m.categoryId || "";
    $("movementAccount").value = m.accountId || "";
    $("movementAmount").value = (m.cents / 100).toFixed(2);
    $("movementDate").value = m.date;
    $("movementFormTitle").textContent = "Editar movimiento";
    $("movementCancelEdit").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const payDebtId = t.getAttribute("data-pay-debt");
  if (payDebtId) {
    const d = state.debts.find((x) => x.id === payDebtId);
    if (!d) return;
    const raw = prompt("¿Cuánto abonas a «" + d.name + "»? Pendiente: " + fmt(d.cents) + " (€)");
    if (raw === null) return;
    const cents = toCents(raw.replace(",", "."));
    if (!cents || cents <= 0) { toast("Importe no válido"); return; }
    d.cents = Math.max(0, d.cents - cents);
    if (d.cents === 0) state.debts = state.debts.filter((x) => x.id !== d.id);
    saveState(); render(); toast(d.cents === 0 ? "¡Deuda saldada! 🎉" : "Abono registrado");
    return;
  }

});



$("transferForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!beginSubmit(e.target)) return;
  const data = {
    fromAccountId: $("transferFrom").value,
    toAccountId: $("transferTo").value,
    concept: $("transferConcept").value.trim() || "Transferencia",
    cents: toCents($("transferAmount").value),
    date: $("transferDate").value || todayIso(),
  };
  const error = validateTransfer(data);
  if (error) { toast(error); return; }
  const editId = $("transferId").value;
  if (editId) {
    const t = state.transfers.find((x) => x.id === editId);
    if (t) editTransferRecord(t, data);
    toast("Transferencia actualizada");
  } else {
    const t = { id: uid(), ...data };
    state.transfers.push(t);
    adjustTransfer(t, 1);
    toast("Transferencia guardada");
  }
  const from = state.accounts.find((a) => a.id === data.fromAccountId);
  saveState(); resetTransferForm(); render();
  if (from && from.cents < 0) toast("Aviso: «" + from.name + "» ha quedado en negativo (" + fmt(from.cents) + ")");
});
function resetTransferForm() {
  $("transferForm").reset();
  $("transferId").value = "";
  $("transferDate").value = todayIso();
  $("transferFormTitle").textContent = "Nueva transferencia entre cuentas";
  $("transferCancelEdit").hidden = true;
}
$("transferCancelEdit").addEventListener("click", resetTransferForm);
document.addEventListener("click", (e) => {
  const t = e.target;
  const delId = t.getAttribute("data-delete-transfer");
  if (delId) {
    const tr = state.transfers.find((x) => x.id === delId);
    if (!tr) return;
    confirmDelete("¿Eliminar esta transferencia?", [
      ["Concepto", tr.concept], ["Importe", fmt(tr.cents)], ["Fecha", tr.date],
      ["Origen", accountName(tr.fromAccountId)], ["Destino", accountName(tr.toAccountId)],
    ]).then((ok) => {
      if (!ok) return;
      const removed = removeTransfer(delId);
      if (!removed) { toast("Esa transferencia ya no existe"); return; }
      saveState(); render();
      toast("Transferencia eliminada; saldos revertidos", () => {
        if (restoreTransfer(removed)) { saveState(); render(); toast("Transferencia restaurada"); }
      });
    });
    return;
  }
  const editId = t.getAttribute("data-edit-transfer");
  if (editId) {
    const tr = state.transfers.find((x) => x.id === editId);
    if (!tr) return;
    $("transferId").value = tr.id;
    $("transferFrom").value = tr.fromAccountId;
    $("transferTo").value = tr.toAccountId;
    $("transferConcept").value = tr.concept;
    $("transferAmount").value = (tr.cents / 100).toFixed(2);
    $("transferDate").value = tr.date;
    $("transferFormTitle").textContent = "Editar transferencia";
    $("transferCancelEdit").hidden = false;
    $("transferForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

/* ---------- Categorías personalizadas (Fase 2, Módulo 1) ---------- */
function categoryUsage(id) {
  return {
    movements: state.movements.filter((m) => m.categoryId === id).length,
    budgets: state.budgets.filter((b) => b.categoryId === id).length,
  };
}
function renderCategories() {
  const group = (kind, title) => {
    const list = categoriesOfKind(kind);
    return `<h4 class="cat-group">${title}</h4>` + (list.length ? list.map((c) => {
      const u = categoryUsage(c.id);
      return `<div class="item"><div><strong><span class="cat-dot" style="background:${c.color}" aria-hidden="true"></span>${escapeHtml(c.name)}</strong>
        <small>${u.movements} movimiento(s)${u.budgets ? " · " + u.budgets + " presupuesto(s)" : ""}</small></div>
        <span class="item-actions">
          <button class="btn ghost small" type="button" data-rename-category="${c.id}">Renombrar</button>
          <button class="btn ghost small" type="button" data-delete-category="${c.id}">Eliminar</button>
        </span></div>`;
    }).join("") : emptyMsg("Sin categorías de " + (kind === "income" ? "ingreso" : "gasto") + ". Crea la primera arriba."));
  };
  $("categoryList").innerHTML = group("expense", "Gastos") + group("income", "Ingresos");
}
function duplicateCategory(name, kind, exceptId) {
  return state.categories.some((c) => c.kind === kind && c.id !== exceptId && normName(c.name) === normName(name));
}
$("categoryForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("categoryName").value.trim();
  const kind = $("categoryKind").value;
  if (!name) return;
  if (duplicateCategory(name, kind, null)) {
    toast("Ya existe una categoría de " + (kind === "income" ? "ingreso" : "gasto") + " llamada «" + name + "»"); return;
  }
  state.categories.push({ id: uid(), name, kind, color: $("categoryColor").value });
  saveState(); e.target.reset(); render(); toast("Categoría creada");
});
document.addEventListener("click", (e) => {
  const t = e.target;
  const renameId = t.getAttribute("data-rename-category");
  if (renameId) {
    const c = categoryOf(renameId); if (!c) return;
    const name = prompt("Nuevo nombre para la categoría:", c.name);
    if (name === null) return;
    const clean = name.trim();
    if (!clean) { toast("El nombre no puede estar vacío"); return; }
    if (duplicateCategory(clean, c.kind, c.id)) { toast("Ya existe otra categoría con ese nombre"); return; }
    c.name = clean; saveState(); render(); toast("Categoría renombrada"); return;
  }
  const deleteId = t.getAttribute("data-delete-category");
  if (deleteId) {
    const c = categoryOf(deleteId); if (!c) return;
    const u = categoryUsage(deleteId);
    if (!confirm("¿Eliminar la categoría «" + c.name + "»? " + u.movements + " movimiento(s) y " + u.budgets +
      " presupuesto(s) pasarán a «" + NO_CATEGORY + "». Ningún movimiento se borra.")) return;
    state.movements.forEach((m) => { if (m.categoryId === deleteId) m.categoryId = ""; });
    state.budgets.forEach((b) => { if (b.categoryId === deleteId) b.categoryId = ""; });
    state.categories = state.categories.filter((x) => x.id !== deleteId);
    saveState(); render(); toast("Categoría eliminada; movimientos en «" + NO_CATEGORY + "»");
  }
});

/* ---------- Configuración: exportar / importar / demo / borrar ---------- */
$("auditBtn").addEventListener("click", renderAudit);
$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "pereira-finance-copia.json"; a.click();
  URL.revokeObjectURL(url);
  toast("Copia exportada");
});
$("importInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then((text) => {
    const p = JSON.parse(text);
    const known = ["movements", "accounts", "budgets", "payments", "debts", "goals", "categories", "transfers"];
    if (!p || typeof p !== "object" || Array.isArray(p) || !known.some((k) => Array.isArray(p[k]))) {
      toast("Archivo no válido: no es una copia de Pereira Finance"); return;
    }
    const s = sanitizeState(p);
    const total = known.filter((k) => k !== "categories").reduce((n, k) => n + s[k].length, 0);
    if (!confirm("La copia contiene " + total + " registros válidos. Importar reemplazará tus datos actuales de este navegador. ¿Continuar?")) return;
    state = s; saveState(); render(); toast("Copia importada");
  }).catch(() => toast("Archivo no válido"));
  e.target.value = "";
});
$("demoBtn").addEventListener("click", () => {
  if (!confirm("Se añadirán datos de EJEMPLO ficticios para probar la app. Podrás borrarlos con «Borrar todos mis datos». ¿Continuar?")) return;
  const today = todayIso();
  const accId = uid();
  state.accounts.push({ id: accId, name: "Ejemplo: Banco", cents: 85000 });
  state.movements.push(
    { id: uid(), type: "ingreso", concept: "Ejemplo: nómina", categoryId: (state.categories.find((c) => c.kind === "income" && c.name === "Trabajo") || {}).id || "", accountId: accId, cents: 200000, date: today },
    { id: uid(), type: "gasto", concept: "Ejemplo: alquiler", categoryId: (state.categories.find((c) => c.kind === "expense" && c.name === "Casa") || {}).id || "", accountId: accId, cents: 79000, date: today },
    { id: uid(), type: "gasto", concept: "Ejemplo: compra semanal", categoryId: (state.categories.find((c) => c.kind === "expense" && c.name === "Comida") || {}).id || "", accountId: accId, cents: 6540, date: today }
  );
  state.budgets.push({ id: uid(), categoryId: (state.categories.find((c) => c.kind === "expense" && c.name === "Comida") || {}).id || "", limitCents: 30000 });
  state.payments.push({ id: uid(), name: "Ejemplo: alquiler", cents: 79000, day: 1 });
  state.debts.push({ id: uid(), name: "Ejemplo: tarjeta", cents: 25000 });
  state.goals.push({ id: uid(), name: "Ejemplo: fondo de emergencia", description: "Datos ficticios de ejemplo", targetCents: 100000, savedCents: 15000, deadline: "", kind: "emergencia", ops: [] });
  saveState(); render(); toast("Datos de ejemplo cargados (ficticios)");
});
$("wipeBtn").addEventListener("click", () => {
  if (!confirm("¿Borrar TODOS tus datos de Pereira Finance en este navegador? No se puede deshacer.")) return;
  if (!confirm("Última confirmación: se borran movimientos, cuentas, presupuestos, pagos, deudas y metas.")) return;
  state = emptyState(); saveState(); render(); toast("Datos borrados"); /* emptyState siembra categorías base */
});

/* ---------- Arranque ---------- */
$("movementDate").value = todayIso();
$("transferDate").value = todayIso();
$("goalOpDate").value = todayIso();
applyTheme(localStorage.getItem(THEME_KEY) || "dark");
render();

/* PWA: registrar service worker (solo en https o localhost) */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* sin PWA si falla */ });
}

/* ---------- FINTECH 2027 · Fase 1: ojo, saludo y acciones rápidas ----------
   Solo presentación y navegación: no toca estado financiero ni localStorage
   de datos (solo guarda la preferencia de ocultar cantidades). */
(function () {
  var HIDE_KEY = "pereira-finance-hide-amounts";
  var eye = $("toggleAmounts");
  function applyHidden(hidden) {
    document.documentElement.classList.toggle("amounts-hidden", hidden);
    if (eye) {
      eye.setAttribute("aria-pressed", String(hidden));
      eye.setAttribute("aria-label", hidden ? "Mostrar cantidades" : "Ocultar cantidades");
    }
    try { localStorage.setItem(HIDE_KEY, hidden ? "1" : "0"); } catch (e) { /* sin persistencia */ }
  }
  if (eye) eye.addEventListener("click", function () {
    applyHidden(!document.documentElement.classList.contains("amounts-hidden"));
  });
  try { applyHidden(localStorage.getItem(HIDE_KEY) === "1"); } catch (e) { /* visible por defecto */ }

  var greet = $("dashGreeting");
  if (greet) {
    var h = new Date().getHours();
    greet.textContent = h < 7 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
  }

  var sheet = $("quickSheet"), fab = $("quickFab"), lastFocus = null;
  function openSheet() {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    var first = sheet.querySelector("button");
    if (first) first.focus();
  }
  function closeSheet() {
    sheet.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (fab) fab.addEventListener("click", openSheet);
  if (sheet) {
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    $("sheetClose").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !sheet.hidden) closeSheet();
    });
  }

  function focusField(id) {
    var el = $(id);
    if (!el) return;
    setTimeout(function () {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.focus({ preventScroll: true });
    }, 60);
  }
  document.addEventListener("click", function (e) {
    var q = e.target.closest("[data-quick]");
    if (sheet && !sheet.hidden && (q || e.target.closest("[data-nav]"))) closeSheet();
    if (!q) return;
    var kind = q.getAttribute("data-quick");
    if (kind === "gasto" || kind === "ingreso") {
      showScreen("movimientos");
      var type = $("movementType");
      type.value = kind;
      type.dispatchEvent(new Event("change"));
      focusField("movementConcept");
    } else if (kind === "transferir") {
      showScreen("movimientos");
      focusField("transferFrom");
    } else if (kind === "deuda") {
      showScreen("deudas");
      focusField("debtName");
    }
  });
})();
