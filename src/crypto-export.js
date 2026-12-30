"use strict";
/* Fase 4.2: exportación cifrada AES-256-GCM (Web Crypto) con clave
   derivada por PBKDF2-SHA-256, salt e IV aleatorios por archivo.
   Formato versionado documentado en docs/FASE-4-2-CIFRADO.md.
   La contraseña nunca se almacena ni se registra. */
(function (root) {
  const FORMAT = "pereira-finance-encrypted";
  const VERSION = 1;
  const ITERATIONS = 600000; /* OWASP PBKDF2-HMAC-SHA256 */
  const enc = new TextEncoder(), dec = new TextDecoder();
  const subtle = () => {
    const c = root.crypto;
    if (!c || !c.subtle) throw new Error("Web Crypto no disponible: se requiere HTTPS o localhost");
    return c.subtle;
  };
  const b64 = (buf) => {
    const bytes = new Uint8Array(buf); let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return root.btoa ? root.btoa(s) : Buffer.from(bytes).toString("base64");
  };
  const unb64 = (str) => {
    if (typeof str !== "string" || !/^[A-Za-z0-9+/=]+$/.test(str))
      throw new Error("archivo cifrado incompleto o corrupto: base64 no válido");
    const bin = root.atob ? root.atob(str) : Buffer.from(str, "base64").toString("binary");
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const aad = () => enc.encode(FORMAT + ":v" + VERSION);
  async function deriveKey(password, salt, iterations) {
    const base = await subtle().importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return subtle().deriveKey(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function encryptState(state, password) {
    if (!password || String(password).length < 8)
      throw new Error("la contraseña debe tener al menos 8 caracteres");
    const salt = root.crypto.getRandomValues(new Uint8Array(16));
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(String(password), salt, ITERATIONS);
    const plain = enc.encode(JSON.stringify({ app: "pereira-finance", exportedAt: new Date().toISOString(), state }));
    const cipher = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: aad() }, key, plain);
    return {
      format: FORMAT, version: VERSION, createdAt: new Date().toISOString(),
      kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt: b64(salt) },
      cipher: { name: "AES-GCM", keyLength: 256, iv: b64(iv) },
      ciphertext: b64(cipher),
    };
  }
  function isEncrypted(p) {
    return !!(p && typeof p === "object" && p.format === FORMAT);
  }
  async function decryptEnvelope(env, password) {
    if (!isEncrypted(env)) throw new Error("no es una exportación cifrada de Pereira Finance");
    if (env.version !== VERSION) throw new Error("versión de cifrado no soportada: " + env.version);
    if (!env.kdf || env.kdf.name !== "PBKDF2" || env.kdf.hash !== "SHA-256" ||
        !Number.isInteger(env.kdf.iterations) || env.kdf.iterations < 100000 ||
        !env.cipher || env.cipher.name !== "AES-GCM" || !env.ciphertext)
      throw new Error("archivo cifrado incompleto o corrupto: cabecera no válida");
    const salt = unb64(env.kdf.salt), iv = unb64(env.cipher.iv), data = unb64(env.ciphertext);
    if (salt.length < 16 || iv.length !== 12 || data.length < 17)
      throw new Error("archivo cifrado incompleto o corrupto: longitudes no válidas");
    const key = await deriveKey(String(password || ""), salt, env.kdf.iterations);
    let plain;
    try {
      plain = await subtle().decrypt({ name: "AES-GCM", iv, additionalData: aad() }, key, data);
    } catch (e) {
      /* GCM autentica: contraseña errónea y manipulación son indistinguibles */
      throw new Error("contraseña incorrecta o archivo manipulado/corrupto: autenticación fallida");
    }
    let payload;
    try { payload = JSON.parse(dec.decode(plain)); }
    catch (e) { throw new Error("contenido descifrado no válido"); }
    if (!payload || payload.app !== "pereira-finance" || !payload.state)
      throw new Error("contenido descifrado no es una copia de Pereira Finance");
    return payload.state;
  }
  /* Informe de descartes: espejo de las reglas de sanitizeState en app.js.
     No modifica nada; permite cancelar antes de aplicar. */
  function analyzeImport(raw) {
    const rejected = [], accepted = {};
    const collections = ["categories","accounts","movements","transfers","budgets","payments","debts","goals"];
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      return { accepted, rejected: [{ collection: "-", index: -1, reason: "el contenido no es un objeto de estado" }], totalAccepted: 0, totalRejected: 1 };
    const num = (v) => Number.isFinite(v);
    const rules = {
      categories: (c) => (!c.name || !String(c.name).trim()) ? "categoría sin nombre" : null,
      accounts: (a) => (!a.name ? "cuenta sin nombre" : !num(a.cents) ? "saldo no numérico" : null),
      movements: (m) => (!m.concept ? "movimiento sin concepto" : (!num(m.cents) || m.cents <= 0) ? "importe no válido (debe ser > 0)" : null),
      transfers: (t) => ((!num(t.cents) || t.cents <= 0) ? "importe no válido (debe ser > 0)"
        : t.fromAccountId === t.toAccountId ? "transferencia a la misma cuenta" : null),
      budgets: (b) => (!num(b.limitCents) || b.limitCents <= 0) ? "límite no válido (debe ser > 0)" : null,
      payments: (x) => (!x.name ? "pago sin nombre" : (!num(x.cents) || x.cents <= 0) ? "importe no válido (debe ser > 0)" : null),
      debts: (d) => (!d.name ? "deuda sin nombre" : (!num(d.cents) || d.cents <= 0) ? "importe no válido (debe ser > 0)" : null),
      goals: (g) => (!g.name ? "objetivo sin nombre" : (!num(g.targetCents) || g.targetCents <= 0) ? "objetivo no válido (debe ser > 0)" : null),
    };
    for (const key of collections) {
      accepted[key] = 0;
      if (raw[key] === undefined) continue;
      if (!Array.isArray(raw[key])) {
        rejected.push({ collection: key, index: -1, reason: "la colección no es una lista" });
        continue;
      }
      const seenCat = new Set();
      raw[key].forEach((item, index) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          rejected.push({ collection: key, index, reason: "registro no es un objeto" }); return;
        }
        let reason = rules[key](item);
        if (!reason && key === "categories") {
          const k = (item.kind === "income" ? "income" : "expense") + "|" + String(item.name).trim().toLowerCase();
          if (seenCat.has(k)) reason = "categoría duplicada";
          else seenCat.add(k);
        }
        if (reason) rejected.push({ collection: key, index, reason });
        else accepted[key]++;
      });
    }
    const totalAccepted = Object.values(accepted).reduce((a, b) => a + b, 0);
    return { accepted, rejected, totalAccepted, totalRejected: rejected.length };
  }
  const api = { FORMAT, VERSION, ITERATIONS, encryptState, decryptEnvelope, isEncrypted, analyzeImport };
  root.PF_CRYPTO = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
