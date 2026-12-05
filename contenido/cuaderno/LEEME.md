# Cuaderno de guionista · Cómo publicar un artículo

Cada artículo es un archivo de texto en Markdown dentro de `contenido/cuaderno/articulos/`. Un script lo convierte en una página HTML común en `cuaderno/`, y GitHub Pages la publica como el resto del sitio.

Se publica en `https://gonzalopalomequemp.github.io/cuaderno/<nombre-del-artículo>/`.

---

## Paso a paso

### 1. Creá el archivo

1. Copiá `contenido/cuaderno/plantilla.md` dentro de `contenido/cuaderno/articulos/`.
2. Renombralo con la fecha y unas palabras del título, en minúsculas y con guiones:

   ```
   contenido/cuaderno/articulos/2027-01-15-el-personaje-que-no-quiere-nada.md
   ```

   La fecha del principio se descarta. La dirección del artículo sale del resto del nombre: `…/cuaderno/el-personaje-que-no-quiere-nada/`.

### 2. Completá el encabezado

El archivo empieza con un bloque entre dos líneas `---`. Cada línea es `campo: valor`.

```
---
titulo: El personaje que no quiere nada
subtitulo: Una frase o dos que presentan el artículo.
fecha: 2027-01-15
categoria: Personajes
etiquetas: [deseo, conflicto, protagonistas]
imagen: portada.jpg
imagen_alt: Descripción de la imagen para quien no la ve
imagen_pie: Pie de foto (opcional)
estado: borrador
---
```

| Campo | ¿Obligatorio? | Para qué sirve |
|---|---|---|
| `titulo` | Sí | Título del artículo. |
| `fecha` | Sí | Fecha de publicación, en formato `AAAA-MM-DD`. Si es futura, el artículo queda programado y no aparece hasta ese día (ver «Programar»). |
| `categoria` | Sí | Una de: Cine, Escritura, Guion, Personajes, Estructura narrativa, Proceso creativo, Videojuegos, Creación de universos. Las categorías se cambian en `datos/cuaderno.json`. |
| `subtitulo` | No | Bajada debajo del título. También se usa como descripción para buscadores y redes, si no hay `resumen`. |
| `etiquetas` | No | Temas sueltos entre corchetes y separados por comas. Sirven para filtrar y para elegir los artículos relacionados. |
| `imagen` | No | Imagen principal. También es la que aparece al compartir el enlace en redes. |
| `imagen_alt` | Sí, si hay imagen | Qué se ve en la imagen, para lectores de pantalla. |
| `imagen_pie` | No | Pie de foto visible debajo de la imagen. |
| `resumen` | No | Descripción para Google y redes (unos 150 caracteres). Si falta, se usa el subtítulo o el comienzo del texto. |
| `relacionados` | No | Nombres de otros artículos para recomendar al final, por ejemplo `[el-arco-del-antagonista]`. Si no lo ponés, se eligen solos por etiquetas y categoría. |
| `destacado` | No | `sí` para mostrarlo grande en la portada del cuaderno. Si ninguno lo tiene, se destaca el más reciente. |
| `estado` | No | `borrador` lo esconde. `publicado` (o no poner nada) lo publica. |
| `actualizado` | No | Fecha de la última corrección importante, si querés mostrarla. |
| `lectura` | No | Minutos de lectura, si no querés el cálculo automático (200 palabras por minuto). |

### 3. Escribí el texto

Debajo del encabezado va el artículo:

| Escribís | Se ve |
|---|---|
| Una línea en blanco entre párrafos | Párrafos separados |
| `## Subtítulo` | Subtítulo de sección |
| `### Subtítulo menor` | Subtítulo más chico |
| `**negrita**` · `*cursiva*` · `~~tachado~~` | **negrita** · *cursiva* · ~~tachado~~ |
| `[texto](https://dirección)` | Un enlace |
| `- elemento` o `1. elemento` | Listas |
| `> texto` | Cita común, con una línea al costado |
| `>> texto` y, en la última línea, `>> — Autor` | Cita destacada: grande, con línea roja y firma |
| `![qué se ve](foto.jpg "Pie de foto")` | Imagen con pie de foto (en una línea sola) |
| `![qué se ve](foto.jpg "Pie"){ancha}` | Imagen más ancha que el texto |
| ` ```guion ` … ` ``` ` | Fragmento de guion con el formato de la hoja |
| `---` | Separador |

El HTML escrito dentro del texto se muestra tal cual y no se interpreta. Así ningún artículo puede romper la página.

El ejemplo `contenido/cuaderno/ejemplos/ejemplo-de-formato.md` usa todos estos recursos. Los ejemplos **nunca se publican**: aparecen solo en la vista previa local.

### 4. Agregá las imágenes

1. Creá la carpeta `img/cuaderno/<nombre-del-artículo>/`. Por ejemplo: `img/cuaderno/el-personaje-que-no-quiere-nada/`.
2. Poné ahí las imágenes en JPG, de unos 1600 px de ancho como máximo.
3. En el artículo nombralas solo por el archivo: `imagen: portada.jpg` o `![…](escena-2.jpg "…")`.

También se puede usar una imagen que ya esté en el sitio con su ruta completa: `img/hojeos-3.jpg`.

### 5. Revisalo en tu computadora (vista previa)

```
python3 herramientas/generar_cuaderno.py --vista-previa
python3 -m http.server
```

Abrí <http://localhost:8000/cuaderno-vista-previa/> en el navegador.

- La vista previa muestra también los borradores, los ejemplos y los artículos programados, con una franja roja arriba.
- Esa carpeta no se sube a GitHub: está en `.gitignore`.
- Si falta un campo, la categoría no existe o no encuentra una imagen, el script lo dice en castellano y no publica nada hasta que se corrija.

En Windows, si `python3` no funciona, usá `py` en su lugar.

### 6. Publicalo

1. Cambiá `estado: borrador` por `estado: publicado` (o borrá esa línea).
2. Generá y subí los cambios. Hay dos maneras: elegí una.

**A. En tu computadora (recomendado):**

```
python3 herramientas/generar_sitio.py
git add contenido/cuaderno img/cuaderno cuaderno sitemap.xml
git commit -m "Cuaderno: el personaje que no quiere nada"
git push
```

**B. Sin instalar nada:** subí solo el archivo `.md` y sus imágenes a la rama `main`. También sirve hacerlo desde la web de GitHub, con «Add file → Upload files». El flujo de GitHub Actions `.github/workflows/cuaderno.yml` genera el HTML, lo guarda con un commit y pide la publicación. En la pestaña **Actions** se ve si salió bien. Si hay un error en el artículo, el flujo falla con el mismo mensaje que daría la vista previa, y no se publica nada.

En unos minutos el artículo está en línea.

---

## Importante: el repositorio es público

Los archivos `.md`, también los borradores, se pueden leer en GitHub y en la dirección directa del archivo, aunque no aparezcan en el cuaderno. `robots.txt` les pide a los buscadores que no los indexen, pero eso no los vuelve privados.

Si un texto todavía no puede verse, escribilo fuera del repositorio y copialo a `articulos/` recién cuando lo vayas a publicar.

## Programar un artículo

Poné una `fecha` futura y publicalo normalmente. No aparece en el sitio hasta ese día.

El flujo de GitHub Actions se ejecuta todos los días a las 6:17 de Montevideo y lo publica solo. Si no usás Actions, el día de la fecha volvé a correr `python3 herramientas/generar_sitio.py` y subí los cambios.

## Corregir o despublicar

- **Corregir:** editá el `.md`, regenerá y subí. Si la corrección es importante, agregá `actualizado: AAAA-MM-DD`.
- **Despublicar:** poné `estado: borrador`, o borrá el archivo, y regenerá. Su página se elimina sola.
- **Cambiar la dirección:** no conviene una vez publicado, porque los enlaces viejos dejan de funcionar.

## Qué se genera

| Archivo | Contenido |
|---|---|
| `cuaderno/index.html` | Portada: destacado, recientes, buscador y filtros por categoría |
| `cuaderno/<artículo>/index.html` | Cada artículo, con sus metadatos para buscadores y redes (Open Graph y datos estructurados) |
| `cuaderno/categoria/<categoría>/index.html` | Una página por categoría con artículos |
| `cuaderno/datos.js` | Índice para el buscador |
| `cuaderno/feed.xml` | RSS, para seguir el cuaderno desde un lector de noticias |

Todo lo que está en `cuaderno/` se borra y se vuelve a escribir en cada generación: **no edites ni guardes nada ahí**.

Mientras no haya artículos publicados, la portada del cuaderno muestra un aviso discreto («Todavía no hay artículos publicados») y la lista de temas.

## Archivos del sistema

| Archivo | Qué es |
|---|---|
| `contenido/cuaderno/articulos/` | Tus artículos |
| `contenido/cuaderno/ejemplos/` | Ejemplos de formato (no se publican) |
| `contenido/cuaderno/plantilla.md` | Plantilla para copiar |
| `datos/cuaderno.json` | Nombre de la sección, textos de la portada, categorías, artículo destacado fijo (`"destacado": "nombre-del-artículo"`) |
| `herramientas/generar_cuaderno.py` | El generador (Python, sin dependencias) |
| `herramientas/markdown_simple.py` | El conversor de Markdown |
| `css/cuaderno.css` | Diseño de la sección |
| `js/cuaderno.js` | Buscador, filtros y barra de progreso de lectura |
| `.github/workflows/cuaderno.yml` | Generación automática en GitHub |
