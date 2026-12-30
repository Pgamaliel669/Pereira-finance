# Fase 4.2 — Privacidad y exportación cifrada

Rama: `feature/pereira-finance-independiente`. Sin servicios externos,
sin datos reales en el código. Las copias locales de la Fase 4.1 no se
tocan ni se eliminan al exportar/importar.

## Formato de archivo cifrado (versión 1)

JSON con extensión sugerida `.pfenc.json`:

```json
{
  "format": "pereira-finance-encrypted",
  "version": 1,
  "createdAt": "ISO-8601",
  "kdf":    { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<base64 16 bytes>" },
  "cipher": { "name": "AES-GCM", "keyLength": 256, "iv": "<base64 12 bytes>" },
  "ciphertext": "<base64: AES-256-GCM(estado) + tag de autenticación>"
}
```

- Clave AES-256 derivada con PBKDF2-HMAC-SHA-256, 600.000 iteraciones
  (recomendación OWASP), salt aleatorio de 16 bytes por archivo.
- IV aleatorio de 12 bytes por archivo; datos asociados (AAD)
  `pereira-finance-encrypted:v1` ligan formato y versión al cifrado.
- AES-GCM autentica: contraseña incorrecta y archivo manipulado o
  corrupto se rechazan igual, sin descifrar nada. Cabeceras incompletas,
  iteraciones rebajadas (<100.000) o longitudes inválidas se rechazan
  antes de derivar.
- La contraseña (mínimo 8 caracteres) nunca se almacena ni se registra.
  Si se olvida, el archivo no se puede recuperar: no hay puerta trasera.
- Requiere Web Crypto: HTTPS o localhost.

## Compatibilidad

- La exportación JSON anterior (sin cifrar) se mantiene y se etiqueta
  como tal en la interfaz; importar una antigua avisa de que no está
  cifrada. Estrategia de migración: exportar cifrado de aquí en
  adelante y borrar las copias planas antiguas cuando ya no hagan falta.
- Importar (cifrado o plano) muestra antes un informe de descartes:
  registros aceptados y rechazados por colección con el motivo de cada
  rechazo, y permite cancelar sin aplicar nada. Nada se modifica hasta
  validar el archivo completo; al aplicar, la Fase 4.1 crea la copia
  automática previa y el marcador de importación protegida.

## Pruebas

`node tests/fase42.test.js`: contraseña correcta/incorrecta, archivo
manipulado, cabecera rebajada, incompleto, descartes con motivos,
importación válida con copia previa, interrupción con recuperación y
cancelación sin efectos. Criptografía real de Web Crypto en Node;
pendiente la prueba manual en navegador/dispositivo.
