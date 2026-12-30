# Auditoría PWA Android — Pereira Finance independiente
Error corregido: los iconos reales se llaman `Icono-192.png`/`Icono-512.png` (I mayúscula) y manifest/SW/index apuntaban a `icon-*.png` en minúscula: 404 en servidores sensibles a mayúsculas, instalación degradada. Rutas corregidas, tema petróleo #142536, id, metas Apple/Safari, caché SW renovada.
Chrome/Brave: HTTPS, manifest válido, iconos 192+512, SW con fetch y offline: criterios cumplidos en código; instalación real pendiente de prueba física del usuario.
Safari iPhone: apple-touch-icon y metas standalone añadidas; instalación manual Compartir → Añadir a pantalla de inicio; purga iOS posible, mantener export JSON.
Guía: servir rama por HTTPS (Codespaces), abrir en Chrome/Brave Android, menú → Instalar aplicación, abrir desde icono, modo avión, cerrar/reabrir.
