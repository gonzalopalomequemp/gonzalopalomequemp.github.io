# Web de Gonzalo Palomeque

Sitio personal publicado con GitHub Pages en <https://gonzalopalomequemp.github.io/>.

Es HTML, CSS y JavaScript sin frameworks, sin dependencias y sin un paso de compilación obligatorio: lo que está en el repositorio es exactamente lo que se publica. Algunas páginas (obras, proyectos y reseñas) se arman con unos scripts de Python a partir de los archivos de datos, y el resultado queda guardado en el repositorio como HTML común.

---

## Estructura

```
index.html                 Portada (una sola página con secciones y anclas: #obra, #desarrollo, #juegos…)
descubrimientos.js         Registros y reseñas de «Fuera de guion» (fuente original; se edita a mano)
contenido/cuaderno/        Artículos del «Cuaderno de guionista» en Markdown (ver su LEEME.md)

datos/                     ← CONTENIDO EDITABLE
  cortos.json              Cortometrajes: fichas, sinopsis, premios, créditos, fotogramas
  proyectos.json           Proyectos en desarrollo
  universo/                Personajes, lugares, historias, cronología y spoilers de Xunniverse
  fuera-de-guion.json      Reseña destacada, favoritos, portadas de «Fuera de guion»
  portada.js               Showreel, escena oculta y novedades de la portada
  cuaderno.json            Textos y categorías del «Cuaderno de guionista»
  servicios.json           Servicios, «Cómo trabajo», preguntas frecuentes, contacto, redes y Formspree
  sobre-mi.json            Biografías (castellano e inglés), áreas, formación, reconocimientos académicos y campos opcionales

css/                       ← ESTILOS
  variables.css            Colores, tipografías, márgenes y tamaños (único lugar donde se definen)
  base.css                 Reinicio, texto general y utilidades
  componentes.css          Piezas reutilizables: menú, botones, encabezados, galería, visor, pie…
  sistema.css              Sistema visual (fase 2C): componentes «sv-» e identidades de sección. Hoy solo lo carga la guía
  portada.css              Secciones propias de la portada
  obra.css                 Páginas de cortometraje
  proyecto.css             Páginas de proyectos en desarrollo
  fuera-de-guion.css       Revista, catálogo y reseñas
  cuaderno.css             Portada editorial y lectura del «Cuaderno de guionista»
  servicios.css            Servicios, «Cómo trabajo», preguntas frecuentes y formulario de contacto
  sobre-mi.css             Retrato, biografía, trayectoria y reconocimientos (portada, /sobre-mi/ y /en/about/)

js/                        ← COMPORTAMIENTO
  comun.js                 Menú móvil, visor de imágenes, compartir enlace (todas las páginas)
  portada.js               Lógica de la portada (sección activa, escena, novedades, filtros…)
  portada-foto.js          Filmoteca de la primera pantalla (anterior/siguiente, teclado, toque; sin reproducción automática)
  fuera-de-guion.js        Buscador, filtros y recomendación al azar del catálogo
  cuaderno.js              Buscador y filtros del Cuaderno, barra de progreso de lectura
  contacto.js              Formulario de contacto: validación, correo armado (mailto) o Formspree

herramientas/              ← SCRIPTS QUE ARMAN LAS PÁGINAS (Python 3, solo biblioteca estándar)
  generar_sitio.py         Regenera todo en un paso (es el que hay que usar)
  generar_obras.py         obra/ ← datos/cortos.json
  generar_proyectos.py     proyectos/ ← datos/proyectos.json
  generar_fuera_de_guion.py  fuera-de-guion/ ← descubrimientos.js
  generar_cuaderno.py      cuaderno/ ← contenido/cuaderno/articulos/*.md (con --vista-previa: borradores y ejemplos)
  markdown_simple.py       Conversor de Markdown a HTML (sin dependencias)
  imagenes.py              Versiones responsive (sin ampliar ni recortar) de fotogramas y arte conceptual, compartidas por portada, obra y proyectos
  generar_portada.py       Filmoteca de la primera pantalla de index.html ← datos/cortos.json (y sus imágenes en img/portada/filmoteca/)
  generar_servicios.py     Secciones Servicios y Contacto de index.html ← datos/servicios.json
  generar_sobre_mi.py      «Sobre mí» de index.html, sobre-mi/ y en/about/ ← datos/sobre-mi.json + cortos + proyectos
  optimizar_imagenes.py    Versiones WebP en varios tamaños (img/opt/) y <picture> en todas las páginas
  seo.py                   Datos estructurados del sitio, migas de pan en cada página y 404.html
  nueva_pagina.py          Crea una página nueva con el diseño del sitio
  comun.py                 Cabecera, menú, pie y sitemap compartidos
  leer_descubrimientos.py  Lee descubrimientos.js sin modificarlo
  fuentes/                 Montserrat y Courier Prime (licencia OFL) para las imágenes para compartir

img/                       Imágenes (ver «Imágenes» más abajo)
  opt/                     Versiones WebP generadas: no se editan, se rehacen solas
  icono.svg, apple-touch-icon.png, icono-*.png   Íconos del sitio (favicon.ico está en la raíz)
fuentes/                   Montserrat y Courier Prime en WOFF2, servidas por el propio sitio (licencia OFL)
404.html                   Página «no encontrada» (generada por seo.py)

obra/<corto>/              ┐
proyectos/<proyecto>/      │
universo/…                 ├ PÁGINAS GENERADAS: no se editan a mano, se pisan al regenerar
fuera-de-guion/…           │
cuaderno/…                 ┘
sitemap.xml, robots.txt    Para buscadores (sitemap.xml también es generado)

xunniverse/                El juego online. Es independiente: no se toca desde acá.
```

**Regla de oro:** el contenido se cambia en `datos/` o en `descubrimientos.js`; después se ejecuta

```
python3 herramientas/generar_sitio.py
```

y se publica. Nunca hace falta editar a mano lo que está dentro de `obra/`, `proyectos/` o `fuera-de-guion/`.

> En Windows, si `python3` no funciona, probá `py herramientas/generar_sitio.py`. Python se descarga de <https://www.python.org/>.

## Qué se genera y qué se edita a mano

| Se edita a mano | Se genera (no editar: el cambio se perdería) |
|---|---|
| `datos/*.json`, `datos/portada.js`, `datos/universo/*.json` | Todo lo que hay en `obra/`, `proyectos/`, `fuera-de-guion/`, `universo/`, `cuaderno/`, `laboratorio/`, `sobre-mi/` y `en/` |
| `descubrimientos.js` | `404.html` y `sitemap.xml` |
| `contenido/cuaderno/articulos/*.md` | Los bloques de `index.html` entre `<!-- NOMBRE:INICIO … -->` y `<!-- NOMBRE:FIN -->` (catálogo, proyectos, servicios, sobre mí, contacto) |
| `css/`, `js/`, `index.html` fuera de esos bloques | `img/opt/` (versiones WebP) y `herramientas/huellas_generadas.json` |

Las páginas generadas empiezan con un comentario que lo recuerda. **Protección contra pisar cambios:** cada generación guarda una huella de todo lo generado (`herramientas/huellas_generadas.json`). Si después alguien edita a mano uno de esos archivos, `generar_sitio.py` (y cada `generar_*.py`) **se detiene sin tocar nada** y lista los archivos afectados. Pasá el cambio a los datos y descartá la edición manual, o ejecutá `python3 herramientas/generar_sitio.py --forzar`, que guarda una copia de lo editado en `ediciones-manuales-respaldo/` (no se sube) y regenera. Para revisar sin generar: `python3 herramientas/proteccion.py verificar`.

---

## Cómo actualizar

### Servicios y Contacto (`datos/servicios.json`)

Las secciones Servicios y Contacto de la portada se arman desde `datos/servicios.json`. En `index.html` están entre las marcas `<!-- SERVICIOS:INICIO -->` … `<!-- SERVICIOS:FIN -->` y `<!-- CONTACTO:INICIO -->` … `<!-- CONTACTO:FIN -->`: lo que está entre ellas no se edita a mano. Después de cambiar el archivo, ejecutá `python3 herramientas/generar_sitio.py`.

- **Servicios:** cada uno tiene `nombre`, `resumen`, `problema` (qué resuelve), `para_quien`, `entregables` (lista), `proceso` (cómo se trabaja) y `cta` (el texto de su botón). El botón lleva al formulario con ese servicio ya elegido.
- **Cómo trabajo:** los cuatro pasos en `como_trabajo.pasos`.
- **Preguntas frecuentes:** escribí la `respuesta` y cambiá `"aprobada": false` por `true`. Solo se publican las que tienen respuesta y están aprobadas; si no hay ninguna, el apartado no aparece. Para un párrafo nuevo dentro de una respuesta, usá `\n\n`.
- **Correo y redes:** `contacto.correo` y `contacto.redes`.
- **Plazos del formulario:** las opciones de `contacto.plazos`.

**El formulario.** GitHub Pages no puede enviar correos. Por eso, mientras `contacto.formspree` esté vacío, el botón dice «Preparar el correo»: arma el mensaje y lo abre en el programa de correo de quien escribe, que lo envía. La página avisa que el mensaje todavía no se envió y ofrece copiar el texto si no se abre ningún programa. Nunca muestra «enviado» sin un servicio real.

**Activar Formspree (opcional):**
1. Creá una cuenta en <https://formspree.io/> con tu correo y creá un formulario nuevo.
2. Copiá su *endpoint*: tiene la forma `https://formspree.io/f/abcd1234`.
3. Pegalo en `datos/servicios.json`, en `"formspree": ""`, ejecutá `python3 herramientas/generar_sitio.py` y publicá.
4. Mandá un mensaje de prueba desde la web. La primera vez, Formspree te pide confirmar el formulario por correo.

Con el endpoint, el botón dice «Enviar consulta» y muestra «Tu consulta se envió» solo cuando Formspree responde que la recibió. Si falla, lo dice, conserva lo escrito y ofrece abrir el mensaje en el programa de correo. Si el valor no tiene la forma de un endpoint de Formspree, el script lo avisa y el formulario sigue usando el correo. Para volver al correo, dejá `"formspree": ""`. El endpoint no es una clave secreta: Formspree lo diseña para estar en páginas públicas.

### Sobre mí (`datos/sobre-mi.json`)

«Sobre mí» tiene tres lugares:
- el bloque de la portada, entre las marcas `<!-- SOBRE-MI:INICIO -->` … `<!-- SOBRE-MI:FIN -->`;
- la página completa `/sobre-mi/`;
- la versión en inglés `/en/about/`.

Los tres se arman desde `datos/sobre-mi.json` con `python3 herramientas/generar_sitio.py`.

Lo que sale solo de otros archivos (no hace falta repetirlo):
- **Obras y premios de cine:** de `datos/cortos.json`. Un corto o un premio nuevo ahí aparece solo en la trayectoria y en «Reconocimientos cinematográficos».
- **Proyectos en desarrollo:** de `datos/proyectos.json`.
- **Correo y redes:** de `datos/servicios.json`.

Campos de `datos/sobre-mi.json`. Todo campo vacío o lista vacía simplemente no se muestra:

| Campo | Para qué |
|---|---|
| `es` / `en` | Biografía breve (`breve`), ampliada (`ampliada`, un párrafo por elemento), texto de la portada (`portada`), cita y áreas creativas. Lo que esté en `en` es la versión en inglés. |
| `en.roles`, `en.premios`, `en.festivales`, `en.materias`, `en.generos` | Traducciones de lo que viene de `cortos.json`. Si agregás un premio o un rol nuevo, el script avisa qué falta traducir. |
| `retrato` | Foto principal, texto alternativo y `credito` (nombre de quien sacó la foto, opcional). |
| `curriculum` | Rutas de los PDF en castellano (`es`) e inglés (`en`). El botón «Descargar currículum» aparece solo cuando el archivo existe. Guardalos en `docs/` con esos nombres. |
| `formacion` | Título, institución y `anio` (opcional: si está vacío no se muestra ningún año). |
| `reconocimientos_academicos` | Año, premio, quién lo otorga, detalle y enlace, en los dos idiomas. Se muestran separados de los de cine. |
| `experiencia` | Opcional, para trabajos: `anio`, `rol`, `rol_en`, `organizacion`, `descripcion`, `descripcion_en`. Con al menos uno aparece la sección «Experiencia profesional». |
| `hitos` | Opcional, para la trayectoria: `anio`, `texto`, `texto_en`, `tipo`, `tipo_en` (por ejemplo, una publicación o un taller). |
| `galeria_rodajes` | Opcional: fotos de rodaje `{"src": "img/rodajes/foto.jpg", "alt": "…", "alt_en": "…"}`. Con al menos una aparece la galería «En rodaje», con visor. |

### Laboratorio creativo (`/laboratorio/`)

Tres herramientas que funcionan enteras en el navegador, sin servidor ni APIs: **generador de ideas** (`laboratorio/ideas/`), **constructor de personajes** (`laboratorio/personajes/`) y **organizador de escaletas** (`laboratorio/escaleta/`).

- Textos de las páginas y listas del generador (géneros, protagonistas, objetivos, conflictos): `datos/laboratorio.json`. Los protagonistas van con artículo («una proyectorista…») y los objetivos en infinitivo («recuperar…»), porque la idea se arma como «Género. Protagonista quiere objetivo, pero conflicto.». Después de editar, ejecutá `generar_sitio.py`.
- Código: `herramientas/generar_laboratorio.py` (páginas), `js/laboratorio.js` (guardado y exportación comunes), `js/lab-ideas.js`, `js/lab-personajes.js`, `js/lab-escaleta.js` y `css/laboratorio.css`.
- **Los borradores de los visitantes se guardan en su propio navegador** (`localStorage`, claves `lab:ideas`, `lab:personajes`, `lab:escaletas`). No llegan a vos ni a ningún servidor. Se pierden si el visitante borra los datos de navegación, usa una ventana privada o cambia de navegador; por eso cada herramienta exporta a TXT y JSON, y el JSON se puede volver a importar. El aviso está en cada página.
- Para sumar una herramienta: agregala en `herramientas` de `datos/laboratorio.json` y escribí su función de página en `generar_laboratorio.py`.

### Detalles cinematográficos

- **Numeración de escenas:** los rótulos de sección de la portada se numeran solos (`1.`, `2.`…) con CSS; entre secciones aparece «CORTE A:». Los lectores de pantalla no los leen.
- **Progreso de lectura:** una línea fina roja bajo la barra de navegación, en páginas largas (`js/comun.js`). No aparece en los artículos del Cuaderno, que ya tienen la suya.
- **Entradas suaves:** algunas piezas de la portada aparecen al llegar a ellas (`IntersectionObserver` en `js/portada.js`). Lo que ya está en pantalla no se anima, y con «reducir movimiento» activado no se anima nada.
- **Escena oculta:** ver `escenaOculta` en la sección de la portada, más abajo.

### Cuaderno de guionista (`/cuaderno/`)

Cada artículo es un archivo Markdown en `contenido/cuaderno/articulos/`. El paso a paso completo (encabezado, formato, imágenes, vista previa, publicación local o con GitHub Actions, programar y despublicar) está en **[`contenido/cuaderno/LEEME.md`](contenido/cuaderno/LEEME.md)**.

Resumen: copiar `contenido/cuaderno/plantilla.md` a `articulos/`, completar el encabezado, escribir, revisar con `python3 herramientas/generar_cuaderno.py --vista-previa`, y publicar con `python3 herramientas/generar_sitio.py` y push. Los ejemplos de `contenido/cuaderno/ejemplos/` nunca se publican.

### Reseñas y registros de «Fuera de guion»

1. Abrí `descubrimientos.js`. Cada mes es un bloque `{ mes: 'Diciembre 2026', items: [ … ] }`; el mes más nuevo va **arriba**.
2. Cada registro tiene este formato:
   ```js
   { tipo: 'Cine', n: 76, titulo: 'Título', autor: 'Director', anio: '1999', nota: 4, texto: [
       'Primer párrafo de la reseña.',
       'Segundo párrafo.'
   ] },
   ```
   - `tipo`: `Cine`, `Series`, `Música`, `Juegos`, `Cómics` o `Libros`.
   - `n`: número correlativo dentro de la categoría (el de Notion). No se puede repetir dentro de la misma categoría.
   - `nota`: `5` 🎖️ Obra maestra · `4` 👍 Está buena · `3` 😅 Meh · `2` 👎 Mala · `1` 💀 Pésima · `null` Sin valorar (nunca `0`).
   - `texto: []` si todavía no hay reseña escrita. Con texto, la obra tiene su propia página.
   - Un registro repetido (una revisión) es válido: se conserva como registro aparte.
3. Ejecutá `python3 herramientas/generar_sitio.py`.

La dirección de cada reseña sale del título y el año (por ejemplo `fuera-de-guion/resenas/god-of-war-ragnarok-2022/`). Si cambiás un título publicado, cambia su dirección.

### Estadísticas, recomendaciones y resumen anual

- `fuera-de-guion/en-numeros/`, `fuera-de-guion/recomendame/` y `fuera-de-guion/resumen/<año>/` calculan todo en el navegador a partir de `descubrimientos.js` (código en `js/estadisticas.js`). Cuando agregás un registro, se actualizan solas, sin generar nada.
- Reglas: un **registro** es cada entrada; una **obra única** junta los registros con la misma categoría y el mismo título (sin distinguir tildes ni mayúsculas, e ignorando «(revisión)»). Los promedios solo usan registros valorados. Los números de Notion no se usan para estadísticas. Los empates no se desempatan.
- La página de resumen de un año nuevo (por ejemplo `resumen/2027/`) se crea la primera vez que ejecutás `generar_sitio.py` con registros de ese año. La comparación entre años aparece sola cuando hay datos de dos años.

### Universo Xunniverse (`/universo/`)

El portal del universo se arma con `datos/universo/` y las cartas del juego.

- **Las cartas se leen del juego en modo solo lectura** (`xunniverse/data/cards.json` e `xunniverse/img/`). El catálogo de cartas las lee en vivo, así que siempre coincide con lo que se juega. Las fichas toman los datos de su carta al regenerar. Nada de `xunniverse/` se modifica.
- `personajes.json` y `lugares.json` tienen una ficha por carta de Personaje y de Ubicación, creada solo con el nombre y la carta. Completá lo que quieras (alias, ilustración, biografía, afiliación, poderes, origen, primera aparición, historias, relaciones, cartas): lo vacío no se muestra. Las cartas nuevas del juego se suman solas como fichas vacías.
- `historias.json`: las historias del universo (enlazan con `datos/proyectos.json`). `cronologia.json`: los acontecimientos, en orden.
- `config.json`: presentación, destacados, novedades y el modo de spoilers.
- **Spoilers:** un texto con spoiler se escribe `{"texto": "...", "spoiler": true, "historia": "el-portal"}`; una ficha entera, con `"spoiler": true`. Con `"spoilers": "advertir"` se publican tapados detrás de un botón; con `"spoilers": "omitir"` no se publican en ningún lado (ni en el código de la página). Lo que tiene spoiler nunca entra en el buscador ni en las descripciones para redes.
- **El juego no es canon:** las conexiones punteadas del mapa son cartas que se nombran entre sí; las líneas llenas, las relaciones que escribís vos.

### Portadas, favoritos y reseña destacada (`datos/fuera-de-guion.json`)

Cada obra se identifica por categoría y número: `cine-75`, `musica-56`, `juegos-3`, `comics-20`, `series-4`, `libros-2`.

```json
"destacada": "cine-71",
"favoritos": ["cine-71", "juegos-3"],
"dominios_autorizados": ["upload.wikimedia.org"],
"portadas": {
  "cine-75": { "src": "img/fuera-de-guion/cine-75.jpg", "alt": "Afiche de Chinatown" }
}
```

- Sin `destacada`, se muestra la reseña más reciente. Sin `favoritos`, la sección no aparece.
- Una portada puede ser un archivo del repositorio o una dirección `https` de un sitio incluido en `dominios_autorizados`. Si falta o no carga, se ve un marcador tipográfico.

### Cortometrajes (`datos/cortos.json`)

Cada corto tiene título, año, género, participación, afiche, sinopsis, premios, fotogramas y créditos. Los campos opcionales (`trailer`, `completo`, `anecdotas`, `detras`, `descargables`) no aparecen mientras estén vacíos.

**Filmoteca (fase 2D).** La sección «Obra realizada» de la portada es el catálogo (no hay otra página: `obra/` redirige ahí) y cada corto tiene su ficha en `obra/<corto>/`. Se arman con `generar_obras.py`:

- `destacado: true` (uno solo) marca la **obra destacada**: fotograma grande, sus premios, la sinopsis y el acceso a la ficha. Cambiarla es cambiar ese campo; no hay que tocar HTML.
- `orden_filmoteca` define el orden editorial del catálogo (la numeración 01, 02… no es un ranking) y el «anterior / siguiente» de las fichas. Si falta, se usa `orden`, que sigue sirviendo para «Sobre mí».
- `fotograma_grilla` es el fotograma de cada obra en el catálogo y `fotograma_principal` el de la cabecera de su ficha (y de la filmoteca de la primera pantalla). Las versiones responsive se crean solas desde el JPG original (`img/obra/` y `img/portada/filmoteca/`, con `herramientas/imagenes.py`): nunca se amplían, recortan ni estiran, y las franjas negras de origen se conservan.
- Las fichas muestran el afiche original (ampliable con el visor) solo si el corto lo tiene; si no, no se inventa uno. Los bloques sin datos (tráiler, video, detrás de escena…) no aparecen.

### Proyectos en desarrollo (`datos/proyectos.json`)

- Para sumar uno: copiá un bloque de `proyectos`, cambiale la clave (será su dirección: `proyectos/<clave>/`) y agregá la clave en `orden`.
- **Galería conceptual (fase 2E).** La sección «En desarrollo» de la portada es el catálogo: todas las historias con la misma jerarquía (arte conceptual 3:2 + hoja de papel con número, título, formato, género, estado si existe y logline), en dos columnas (una en móvil). `orden` es el orden editorial (01, 02…: no es un ranking) y define «anterior / siguiente» en las fichas.
- `formato` define el filtro: `largometraje`, `cortometraje`, `serie`, `novela`, `comic` u `otros`. Solo aparecen botones de los formatos que tienen proyectos; con un solo formato, no hay filtros.
- `portada`: `{ "src": "img/proyectos/concepto/originales/<clave>-concepto.png", "alt": "…", "tipo": "Arte conceptual" }`. El PNG original no se toca: `generar_sitio.py` crea en `img/proyectos/concepto/` las versiones WebP y JPG de 400, 800, 1280 px y el ancho original, sin ampliar ni recortar. `tipo` se muestra como rótulo sobre la imagen. Si un proyecto no tiene imagen, su tarjeta muestra el título en tipografía (nunca un espacio vacío ni una imagen de muestra).
- `universo_compartido` (arriba del archivo): la clave del proyecto que se presenta aparte, como universo compartido (hoy Xunniverse). No entra en la grilla ni en los filtros.
- Opcionales para la ficha: `premisa` (texto) y `vision_autor` (lista de párrafos). Igual que `sinopsis`, `referencias`, `galeria`, `descargables` y `estado`: si están vacíos, el bloque no aparece.
- `tamano` ya no se usa (todas las tarjetas tienen la misma jerarquía); `estilo` (`''`, `roja`, `trama`) solo define la imagen para compartir y la miniatura de un proyecto sin imagen.
- Todo campo vacío (`""` o `[]`) se oculta. Las instrucciones completas están al principio del archivo.
- La imagen para compartir en redes de un proyecto nuevo se crea sola si está instalado Pillow (`pip install pillow`). Sin Pillow, se usa la imagen general.

### Portada: filmoteca, showreel y novedades

- `showreel`: pegá una dirección de YouTube o la ruta de un `.mp4`. Mientras esté vacío, no aparece ni el botón ni el reproductor.
- **Filmoteca** (primera pantalla, a la derecha del nombre): se edita en `datos/cortos.json`.
  - `filmoteca`: el orden de los cortos (el primero es el fotograma inicial; hoy, Pulseada).
  - `fotograma_principal` de cada corto: `{ "src": "img/pulseada-2.jpg", "alt": "…" }`. Se usa el JPG original del repositorio, que no se modifica.
  - `fotograma_grilla`: reservado para la grilla de obras (fase 2D); todavía no se usa.
  - `generar_sitio.py` crea en `img/portada/filmoteca/` las versiones de 800, 1280 y 1920 px (WebP y JPG) sin ampliar nunca el original (si mide 1400 px, la mayor es de 1400) y sin recortar ni estirar: las franjas negras de origen quedan como están. Después arma el bloque `FILMOTECA` de `index.html` con el crédito («Fotograma de Pulseada (2020)», con el año de la ficha), la numeración y el enlace a la ficha.
  - Sin JavaScript se ve el primer fotograma con su ficha; con JavaScript, anterior/siguiente, indicadores de posición, flechas del teclado (← → Inicio Fin) y deslizamiento táctil. No avanza sola.

En `datos/portada.js`:

- `novedades`: las novedades fijas (lo nuevo va arriba). Lo último de «Fuera de guion» se suma solo.
- `escenaOculta`: la escena secreta. Mientras esté vacía, no existe. Cuando tenga texto, el «Fundido a negro.» del pie de la portada se vuelve un botón (accesible con teclado y lector de pantalla) que abre la escena maquetada como página de guion. Formato, un bloque por párrafo y una línea en blanco entre bloques:
  ```js
  escenaOculta: `INT. CINE VACÍO – NOCHE

  Las butacas están vacías. Una sola luz sigue encendida.

  GONZALO
  (en voz baja)
  Todavía falta una escena.

  FUNDIDO A NEGRO:`,
  ```
  `INT.`/`EXT.` → encabezado · MAYÚSCULAS → personaje (la línea siguiente es su diálogo) · `(paréntesis)` → acotación · MAYÚSCULAS terminadas en «:» → transición · lo demás → acción. El ejemplo es solo de formato: la escena la escribís vos.

Este archivo no necesita regenerar nada: alcanza con guardarlo y publicar. Si querés que los visitantes vean el cambio enseguida, ejecutá igual `generar_sitio.py`, que actualiza el `?v=` del archivo en `index.html`.

### Imágenes

| Qué | Carpeta | Formato recomendado |
| --- | --- | --- |
| Afiches de cortos | `img/<corto>-poster.jpg` | JPG vertical, unos 1000 × 1400 px |
| Fotogramas de cortos | `img/<corto>-1.jpg` … `-4.jpg` | JPG horizontal, 1400 px de ancho |
| Filmoteca de la portada | `img/portada/filmoteca/<fotograma>-800/-1280/-1400` | Se crean solas desde el JPG original (no hace falta subirlas) |
| Imagen para compartir (redes) | `img/portada/hojeos-3-1280.jpg` | 1280 × 720: el fotograma de Hojeos reducido en proporción (1280 × 718) con 1 px de negro arriba y abajo (fase 2D; antes estaba estirado). Las demás de `img/portada/` son del fondo anterior: se conservan, ya no se usan |
| Catálogo de obra | `img/obra/<fotograma>-800/-1280/-1400` | Se crean solas desde el JPG original |
| Portadas de «Fuera de guion» | `img/fuera-de-guion/` | JPG vertical (2:3) |
| Arte conceptual de proyectos | `img/proyectos/concepto/originales/<clave>-concepto.png` | Original horizontal 3:2 (hoy 1536 × 1024). Las versiones web (`img/proyectos/concepto/<clave>-concepto-400/-800/-1280/-1536`) se crean solas |
| Imágenes para compartir de proyectos | `img/proyectos/og/<clave>.jpg` | 1200 × 630, tipográficas; se crean solas si faltan |

Toda imagen lleva un texto alternativo (`alt`) que describa lo que se ve. Antes de subir una foto, conviene achicarla (menos de 300 KB es ideal).

### Una página nueva

```
python3 herramientas/nueva_pagina.py prensa "Prensa" --seccion sobre-mi
```

Crea `prensa/index.html` con la cabecera, el menú, los estilos y el pie del sitio, y la suma al sitemap. Escribís el contenido dentro de `<main>`, usando los componentes de `css/componentes.css` (`.boton`, `.bloque`, `.bloque-t`, `.titulo`, `.intro`, `.galeria`…). Si necesita estilos propios, creá `css/prensa.css` y pasalo con `--css prensa.css`.

### Colores, tipografías y medidas (sistema visual)

Están todos en `css/variables.css` (por ejemplo `--rojo`, `--hueso`, `--sans`, `--margen`). Cambiar una variable la cambia en todo el sitio; no hace falta tocar los demás CSS.

Desde la fase 2C hay además **tokens semánticos** que nombran la función y no el color: `--c-texto`, `--c-texto-2`, `--c-acento`, `--c-acento-texto`, `--c-borde-control`, `--c-foco`, `--c-error`, la escala de letra `--t-*`, los espacios `--e-1` … `--e-10`, radios `--radio-*`, duraciones `--dur-*` y capas `--z-*`. Lo nuevo se escribe con estos.

- **Componentes** del sistema: `css/sistema.css` (prefijo `sv-`: tarjetas, etiquetas, estados de proyecto, campos, buscador, filtros, paginación, ventanas, mensajes, estado vacío, carga, separadores). Los que ya existían se reutilizan: `.boton`, `.boton.linea`, `.slug`/`.titulo`/`.intro`, `.galeria` + visor, `.campo`, `.check`.
- **Identidades de sección**: `data-identidad="obra|proyectos|fuera-de-guion|cuaderno|laboratorio|servicios|sobre-mi"` en un contenedor cambia superficies, filetes, rótulos y títulos sin cambiar la paleta.
- **Íconos**: `img/iconos/sistema.svg`, con `<svg class="sv-icono" aria-hidden="true"><use href="img/iconos/sistema.svg#buscar"/></svg>`.
- **Guía visual** (interna, con `noindex`, fuera del menú y del sitemap): `docs/design-system/` → en la vista previa local, `http://localhost:8000/docs/design-system/`.
- Hoja de ruta y problemas pendientes: `docs/ROADMAP.md`.

---

## Rendimiento, SEO y accesibilidad (lo que hace solo el sitio)

- **Imágenes:** `generar_sitio.py` termina con `optimizar_imagenes.py`. Cada JPG o PNG propio se sirve en WebP en el tamaño que necesita cada pantalla (`<picture>` + `srcset`), con el JPG como respaldo, y con ancho y alto declarados para que la página no salte. Las imágenes nuevas se procesan solas la primera vez (necesita Pillow: `pip install pillow`). Para excluir una imagen: atributo `data-sin-opt`.
- **Fuentes:** Montserrat y Courier Prime están en `fuentes/` y se declaran al principio de `css/base.css`. Ya no se cargan desde Google Fonts. Cómo se armó el archivo de Montserrat: `herramientas/fuentes/LEEME.txt`.
- **SEO:** cada página tiene título, descripción, URL canónica, Open Graph y tarjeta de Twitter. `seo.py` agrega los datos estructurados de la persona y del sitio en la portada y las migas de pan en todas las páginas, y escribe `404.html`.
- **Accesibilidad:** enlace «Saltar al contenido», foco visible, contraste AA y áreas táctiles de 44 px. Las animaciones se apagan con «reducir movimiento».

**Medir con Lighthouse la versión publicada:**
1. Abrí la página en Chrome, en una ventana de incógnito (las extensiones alteran el resultado).
2. Abrí las herramientas de desarrollo (F12) → pestaña **Lighthouse**, elegí **Móvil** o **Escritorio** y tocá **Analizar la carga de la página**.
3. Repetilo tres veces y quedate con el valor del medio: el rendimiento varía de una medición a otra.
4. También sirve <https://pagespeed.web.dev/>, que además muestra datos de visitantes reales (Core Web Vitals) cuando el sitio tiene suficiente tráfico.

## Probar antes de publicar

Desde la raíz del repositorio:

```
python3 -m http.server 8000
```

y abrí <http://localhost:8000/>. Así se ve igual que en GitHub Pages, incluidas las direcciones de las páginas internas.

Atajo: `python3 herramientas/vista_previa.py` hace lo mismo y abre el navegador. Con `--red` también se ve desde el celular en la misma red wifi (sirve para probar el multijugador de Xunniverse entre dos dispositivos). Con `--exportar ../vista-previa` prepara una copia marcada con `noindex` para publicarla en **otro** repositorio de GitHub Pages como vista previa, sin tocar la página real.

Pruebas automatizadas: ver [`pruebas/LEEME.md`](pruebas/LEEME.md) (`python3 pruebas/correr.py --rapido`).

## Publicar

GitHub Pages publica la rama `main` tal cual. La única excepción opcional es el Cuaderno: si subís un artículo en Markdown sin generar su HTML, el flujo `.github/workflows/cuaderno.yml` lo genera en GitHub (ver `contenido/cuaderno/LEEME.md`).

**Con GitHub Desktop:**
1. Ejecutá `python3 herramientas/generar_sitio.py` si cambiaste datos.
2. En GitHub Desktop, revisá los cambios, escribí un resumen y tocá **Commit to main**.
3. Tocá **Push origin**. En uno o dos minutos la web se actualiza.

**Rediseño (rama `redesign-v2`):** mientras el rediseño no esté aprobado, se trabaja en esa rama y `main` no se toca. Para publicarlo, una vez autorizado: en GitHub, abrí un *pull request* de `redesign-v2` hacia `main` y fusionalo (o, en GitHub Desktop, cambiá a `main`, **Branch → Merge into current branch → redesign-v2** y **Push origin**). La configuración de GitHub Pages no se cambia.

**Para volver atrás:** existe la etiqueta `v1.0-pre-redesign` y la rama `backup-original-2026-11-29` con la versión anterior al rediseño.

---

## Qué no tocar

- `xunniverse/`: el juego tiene su propio código y sus propias dependencias.
- Las páginas generadas (`obra/`, `proyectos/`, `fuera-de-guion/`, `universo/`, `cuaderno/`, `sitemap.xml`) `sobre-mi/`, `en/` y lo que está entre las marcas SERVICIOS, CONTACTO y SOBRE-MI de `index.html`: se pisan al regenerar.
- No guardes claves ni contraseñas en el repositorio: todo lo que está acá es público.
