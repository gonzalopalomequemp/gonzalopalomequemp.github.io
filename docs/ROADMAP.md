# Hoja de ruta del rediseño «Narrativa esencial»

Documento interno de seguimiento. Rama de trabajo: `redesign-v2`. La web publicada (`main`) no cambia hasta que el autor lo autorice.

## Fases

| Fase | Contenido | Estado |
|---|---|---|
| 2A | Consolidación técnica: respaldo, pruebas, protección contra ediciones manuales | Hecha |
| DESIGN-001 / 002 | Portada «Narrativa esencial» y navegación con desplegables | Hecha (`73cd0f0`) |
| 2B | Portada editorial con filmoteca | Hecha (`4f69b45`), pendiente de aprobación y auditoría |
| 2C | Sistema visual global: tokens, componentes, identidades de sección, guía y regresión visual | Hecha (`26ba643`), pendiente de aprobación y auditoría |
| 2D | Obra realizada / Filmoteca: catálogo (DESIGN-003) y fichas (DESIGN-004) | Hecha, pendiente de aprobación y auditoría |
| 2E | Siguiente sección | No iniciada |

## Problemas técnicos pendientes

Ninguno se corrige sin autorización, porque afectan a secciones fuera de la fase en curso.

| # | Problema | Dónde | Detalle | Propuesta |
|---|---|---|---|---|
| 1 | CLS intermitente | `fuera-de-guion/resumen/2026/` | Entre 0,19 y 0,23 en algunas cargas (`div.ra-compartir`). Ya existía antes del rediseño (medido en `6324b43`) | Reservar el alto del bloque `ra-compartir` antes de que llegue su contenido |
| 2 | LCP móvil de la portada ≈ 3 s (Lighthouse, red lenta simulada; 3,16 s con la hoja `sistema.css` sumada en la 2D) | Portada | La imagen inicial pesa 7 KB; el tiempo lo dominan fuentes y CSS | Precargar solo la fuente de los títulos; evaluar CSS crítico en línea |
| 3 | Safari y Firefox sin verificar | Todo el sitio | Las pruebas automáticas usan Chromium | Probar portada, filmoteca, menús y formularios en Safari (macOS/iOS) y Firefox |
| 4 | Lectores de pantalla reales sin probar | Filmoteca, menús, formularios | axe-core y Lighthouse pasan, pero falta la verificación manual | VoiceOver (iOS/macOS), TalkBack (Android), NVDA (Windows) |
| 5 | Pruebas táctiles en dispositivos físicos | Filmoteca y menú móvil | El deslizamiento se probó con toques simulados | Probar en un teléfono Android y un iPhone |
| 6 | ~~Imagen para compartir (Open Graph) levemente estirada~~ **Resuelto en la 2D** | `img/portada/hojeos-3-1280.jpg` | Era un 16:9 estirado (≈1 %) | Se regeneró en proporción (1280 × 718) sobre un lienzo de 1280 × 720 con 1 px de negro arriba y abajo: mismas medidas, así que no cambió ningún metadato |
| 7 | Tres criterios distintos para filtros activos | `.filtros` (rojo), `.formatos` y `.vista` (marfil), Cuaderno y Laboratorio (rojo) | Detectado en la auditoría de la fase 2C | Migrar a `.sv-filtro` (activo = marfil) en la fase 2D, sección por sección |

| 8 | Referencia visual `portada-completa-390` incompleta | `pruebas/referencias/visual/` | La tomada en la 2C mide 21 451 px y Chromium dejó en blanco todo lo que pasa de 16 384 px | `visual.py` ahora captura en tramos; la candidata nueva está completa. Aprobar la candidata (o una captura corregida del estado 2C) |
| 9 | Peso de la hoja `sistema.css` (22 KB sin comprimir) en la portada y las fichas | Portada y `obra/` | Se carga entera aunque cada página use una parte | Cuando más secciones la usen, evaluar dividirla o minificarla |

## Regresión visual

`pruebas/visual.py` compara capturas con referencias aprobadas (`pruebas/referencias/visual/`). Las referencias iniciales se tomaron de `4f69b45` y siguen **pendientes de aprobación del autor**. Nunca se actualizan solas. Las capturas de la 2D (catálogo, fichas, galería y las portadas completas con el catálogo nuevo) están en `pruebas/referencias/visual/candidatas/`, también pendientes.
