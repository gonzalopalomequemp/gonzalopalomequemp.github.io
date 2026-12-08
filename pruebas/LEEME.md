# Pruebas automatizadas del sitio

Estas pruebas revisan el sitio tal como está en la carpeta del repositorio. Levantan su propio servidor local, así que no hace falta publicar nada. **No modifican el repositorio:** las pruebas que regeneran páginas trabajan sobre una copia temporal.

## Qué hace falta (una sola vez)

1. **Python 3.10 o más nuevo.**
2. **Playwright con Chromium:**
   ```
   pip install -r pruebas/requirements.txt
   python3 -m playwright install chromium
   ```
3. **Node.js 18 o más nuevo:** solo para axe-core (accesibilidad) y Lighthouse.
   ```
   cd pruebas
   npm ci
   cd ..
   ```
   `npm ci` instala exactamente las versiones de `package-lock.json`.

En Windows, si `python3` no funciona, usá `py`.

## Cómo correrlas

Siempre desde la raíz del repositorio:

| Comando | Qué prueba | Tiempo aproximado |
|---|---|---|
| `python3 pruebas/correr.py --rapido` | Estático, consistencia, funcionales y laboratorio | 3–4 min |
| `python3 pruebas/correr.py` | Lo anterior, más el navegador en 7 anchos y Xunniverse | 15–20 min |
| `python3 pruebas/correr.py --completo` | Todo, con la regeneración en copia y Lighthouse | 40–60 min |
| `python3 pruebas/<suite>.py` | Una sola suite (ver la tabla de suites) | — |

El resumen queda en `pruebas/resultados/RESUMEN.md`. El detalle de cada suite queda en `pruebas/resultados/<suite>.json`. Esa carpeta no se sube al repositorio.

Cada resultado tiene uno de estos estados:

- **✔ OK**: pasó.
- **✘ FALLA**: algo no funciona como se espera.
- **· NO VERIFICADO**: no se pudo probar, por ejemplo por falta de internet o de una herramienta. No cuenta como falla.
- **~ OBSERVACIÓN**: algo mejorable o una limitación conocida. No cuenta como falla.

## Suites

| Suite | Qué revisa | Necesita |
|---|---|---|
| `estatico.py` | Todas las páginas HTML: enlaces internos rotos (también anclas e imágenes), títulos, descripciones, canonical, Open Graph, h1, `<main>`, textos alternativos, JSON-LD, sitemap frente a páginas, robots.txt e **instrucciones internas visibles al público** | Solo Python |
| `consistencia.py` | Datos frente a páginas: cortos, proyectos, reseñas frente a `descubrimientos.js`, fichas del universo (y su `noindex`), Laboratorio, Cuaderno, sitemap y ediciones manuales. Con `--regenerar`, regenera el sitio en una copia y exige que el resultado sea **idéntico** al repositorio | Solo Python (con Pillow, igual que el generador) |
| `funcionales.py` | Catálogo (búsqueda, filtros, orden, «Mostrar más», enlace con filtros, «Limpiar»), recomendador, compartir, buscador e índices del universo, cartas (filtros y visor), mapa, formulario de contacto, galería, escena oculta y enlaces externos. Incluye una generación en copia para probar spoilers, que una ficha completada se vuelva indexable y el Cuaderno con su RSS | Playwright |
| `laboratorio.py` | Las tres herramientas del Laboratorio: guardar, recargar, deshacer, exportar, importar y reordenar con teclado y con mouse. También los detalles cinematográficos de la portada | Playwright |
| `navegador.py` | 30 plantillas en 320, 375, 390, 768, 1024, 1440 y 1920 px: desborde, errores de JavaScript, **CLS de carga** (con barras de desplazamiento visibles, como en Windows), axe después de recorrer la página, primer Tab, foco visible, «reducir movimiento», navegación con desplegables, menú móvil y la filmoteca de la portada (fotograma inicial, cinco estados, créditos con año, fichas, teclado, toque, carga diferida, sin JavaScript). Con `--rapido`, solo 375 y 1440 | Playwright y `npm ci` (para axe) |
| `visual.py` | **Regresión visual**: compara la portada completa (1440 y 390 px), la primera pantalla, los menús, el catálogo de obra, dos fichas y la galería abierta, el catálogo de proyectos (con y sin filtro activo) y dos fichas de proyectos (escritorio y móvil) con las capturas aprobadas de `pruebas/referencias/visual/`. Si algo cambia, falla y deja la captura actual y un mapa de diferencias (en rojo) en `pruebas/resultados/visual/`. Las referencias **nunca** se actualizan solas: después de que el autor aprueba un cambio, `python3 pruebas/visual.py --aprobar <caso> …`. `--candidatas` guarda las capturas nuevas o distintas en `pruebas/referencias/visual/candidatas/` sin aprobarlas. Si la portada completa cambia, la prueba delimita la diferencia: dice si lo que está fuera de la zona prevista (por ejemplo `#obra, #desarrollo`) quedó igual | Playwright y Pillow |
| `guia_sistema.py` | Guía del sistema visual (`docs/design-system/`): `css/sistema.css` no cambia nada si se carga en una página que no lo usa, axe y desborde en 5 anchos, foco visible, ventana emergente con teclado, filtros, buscador y «reducir movimiento» | Playwright, Pillow y `npm ci` |
| `proyectos_desarrollo.py` | Proyectos en desarrollo (fase 2E): catálogo «En desarrollo» y fichas contra `datos/proyectos.json` (todos los proyectos, orden y numeración, conteo, Xunniverse aparte, logline y datos exactos, arte conceptual con alt y dimensiones, filtros generados desde los datos, cuenta y restablecer, contacto con asunto, anterior/siguiente), teclado, visor, axe, tamaño táctil, «reducir movimiento» y desborde de 320 a 1440 px | Playwright y `npm ci` |
| `filmoteca_obra.py` | Filmoteca (fase 2D): catálogo «Obra realizada» y fichas contra `datos/cortos.json` (cinco obras, destacada, orden, fotogramas, premios, sinopsis, créditos, afiches, anterior/siguiente), visor con teclado, axe y desborde de 320 a 1440 px | Playwright y `npm ci` |
| `xunniverse.py` | Juego: 12 partidas IA contra IA, partida contra Kotar, multijugador local en dos pestañas, constructor de mazos y reanudar partida. Compara con `referencias/xunniverse_referencia.json`, generada con la versión original del juego. `--probar-parche-reanudar` muestra el diagnóstico de «reanudar» con y sin la solución propuesta, aplicada solo en memoria | Playwright |
| `lighthouse.py` | Rendimiento, accesibilidad, buenas prácticas, SEO y CLS, con 3 corridas por página en móvil y escritorio | `npm ci` |

Para probar una vista previa publicada en lugar del servidor local:

```
PRUEBAS_URL=https://…/ python3 pruebas/funcionales.py
```

Esto vale para todas las suites con navegador.

## Lo que estas pruebas no cubren (hay que probarlo a mano)

- Lectores de pantalla reales: NVDA, VoiceOver y TalkBack.
- Safari y Firefox. Las pruebas usan solo Chromium.
- Celulares y tablets reales. Las pruebas solo simulan el tamaño de pantalla.
- Enlaces externos. Las pruebas revisan su formato; si el entorno no tiene salida a internet, su respuesta queda «sin verificar».
- El multijugador real por internet (ver el procedimiento siguiente).

## Multijugador en dos dispositivos (procedimiento manual)

El multijugador pasa por servidores públicos de mensajes (MQTT): `broker.hivemq.com`, `broker.emqx.io` y `test.mosquitto.org`. No se puede probar con un solo navegador.

**Qué hace falta:**

- Dos dispositivos con internet, por ejemplo una computadora (A) y un celular (B).
- Mejor si están en redes distintas, por ejemplo wifi y datos móviles.
- La dirección del sitio o de la vista previa.

Anotá el navegador y el sistema de cada dispositivo.

| # | Paso | Resultado esperado | ✔/✘ |
|---|---|---|---|
| 1 | En A, abrí `/xunniverse/`, escribí «Ana» y tocá **Crear sala**. | Aparece un código de 5 letras. El punto de conexión se pone verde en menos de 10 s. | |
| 2 | En B, abrí `/xunniverse/`, escribí «Beto», poné el código y tocá **Unirse**. | Los dos pasan a la mesa en menos de 15 s y cada uno ve el nombre del otro. | |
| 3 | Repetí la entrada de B con el **enlace para compartir la sala** en lugar del código. | El código ya aparece escrito en B. | |
| 4 | Jugá 3 turnos completos de cada lado: Minerales, Invocar, Combate y **Terminar turno**. | Cada acción se ve en el otro dispositivo en menos de 3 s. «¡Es tu turno!» aparece en el dispositivo que corresponde. | |
| 5 | Mandá un mensaje por el chat desde cada lado. | Llega al otro. | |
| 6 | Atacá hasta dejar Caído un personaje rival. | Los dos ven el mismo resultado. | |
| 7 | En B, apagá el wifi 20 s y volvé a prenderlo. | Aparece «Se perdió la conexión… Reintentando» y después «Conexión recuperada». La partida sigue. | |
| 8 | **Reanudar (invitado):** en B, recargá la página y volvé a entrar con el mismo nombre y el mismo código. | Hoy **falla**: B recupera los datos pero no vuelve a la mesa. Ver el diagnóstico en `FASE_2A_CONSOLIDACION_TECNICA.md`. | |
| 9 | **Reanudar (anfitrión):** en A, tocá **Salir**, elegí que la partida quede guardada y tratá de volver a entrar. | Hoy no existe la forma de volver a abrir la misma sala como anfitrión. Ver el mismo diagnóstico. | |
| 10 | En un tercer dispositivo, tratá de unirte con el mismo código. | Aparece «Esa sala ya tiene dos jugadores». | |
| 11 | Terminá una partida (Vida en 0). | Los dos ven el final de la partida, con el ganador correcto. | |

Anotá el resultado y la hora de cada paso. Si algo falla, sacá una captura y anotá el código de la sala. Los errores de la consola del navegador también ayudan (F12 → Consola).

**Sin internet:** con dos pestañas del mismo navegador y `?local=1` al final de la dirección. Así lo hace `xunniverse.py`. En ese modo las dos pestañas comparten la partida guardada (la clave `xv_game_<código>`), así que el paso 8 no es representativo.
