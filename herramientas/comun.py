"""Piezas compartidas por los generadores de páginas (obra y proyectos).

Solo usa la biblioteca estándar de Python 3.
"""
import hashlib
import json
import re
import struct
from html import escape
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SITIO = "https://gonzalopalomequemp.github.io"
AUTOR = "Gonzalo Palomeque"
OG_POR_DEFECTO = {"src": "img/portada/hojeos-3-1280.jpg", "ancho": 1280, "alto": 720,
                  "alt": "Fotograma de Hojeos: un ojo dibujado con lápiz rojo"}

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]


def e(t):
    return escape(str(t), quote=True)


def fecha_larga(iso):
    """'2026-12-04' → '4 de diciembre de 2026'."""
    a, m, d = iso.split("-")
    return f"{int(d)} de {MESES[int(m) - 1]} de {a}"


def medidas_jpg(ruta):
    """Ancho y alto de un JPG sin dependencias externas."""
    with open(RAIZ / ruta, "rb") as f:
        datos = f.read()
    i = 2
    while i < len(datos):
        if datos[i] != 0xFF:
            i += 1
            continue
        marca = datos[i + 1]
        if marca in (0xC0, 0xC1, 0xC2):
            alto, ancho = struct.unpack(">HH", datos[i + 5:i + 9])
            return ancho, alto
        largo = struct.unpack(">H", datos[i + 2:i + 4])[0]
        i += 2 + largo
    return None, None


def version(*rutas):
    """Huella corta del contenido, para que el navegador no use CSS/JS viejos."""
    h = hashlib.sha1()
    for p in rutas:
        h.update((RAIZ / p).read_bytes())
    return h.hexdigest()[:8]


HOJAS_COMUNES = ["variables.css", "base.css", "componentes.css"]


def cabeza_comun(base, hojas, ver):
    """Íconos, fuentes propias (precargadas) y hojas de estilo comunes y propias de la página."""
    enlaces = "\n".join(f'<link rel="stylesheet" href="{base}css/{h}?v={ver}">' for h in HOJAS_COMUNES + hojas)
    return f"""{iconos(base)}
<link rel="preload" href="{base}fuentes/montserrat-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{base}fuentes/courier-prime-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
{enlaces}
<noscript><style>.solo-js{{display:none!important}}</style></noscript>"""


def iconos(base):
    """Favicon (SVG para navegadores modernos, ICO de respaldo) e ícono para la pantalla de inicio."""
    return (f'<link rel="icon" href="{base}favicon.ico" sizes="48x48">\n'
            f'<link rel="icon" href="{base}img/icono.svg" type="image/svg+xml">\n'
            f'<link rel="apple-touch-icon" href="{base}img/apple-touch-icon.png">')


def cabecera(base, activo):
    """Barra de navegación igual a la de la portada. `activo` es el ancla de la sección actual."""
    # (clave, texto, destino): las anclas llevan a secciones de la portada; «cuaderno/» es una página propia
    items = [("obra", "Obra", "#obra"), ("desarrollo", "En desarrollo", "#desarrollo"), ("juegos", "Xunniverse", "#juegos"),
             ("servicios", "Servicios", "#servicios"), ("descubriendo", "Fuera de guion", "#descubriendo"),
             ("cuaderno", "Cuaderno", "cuaderno/"),
             ("laboratorio", "Laboratorio", "laboratorio/"), ("sobre-mi", "Sobre mí", "#sobre-mi")]
    actual = ' aria-current="true"'
    lis = "\n".join(
        f'        <li><a href="{base}{destino}"{actual if a == activo else ""}>{t}</a></li>'
        for a, t, destino in items)
    return f"""<a class="saltar" href="#contenido">Saltar al contenido</a>
<header class="barra">
  <div class="envoltura barra-in">
    <a class="firma" href="{base}">Gonzalo <i>Palomeque</i></a>
    <nav aria-label="Principal">
      <button class="boton-menu" id="boton-menu" type="button" aria-expanded="false" aria-controls="menu"><span class="hamb" aria-hidden="true"></span><span id="boton-menu-txt">Menú</span></button>
      <ul class="menu" id="menu">
{lis}
        <li><a class="menu-cta" href="{base}#contacto">Contacto</a></li>
        <li class="menu-pie" aria-hidden="true">EXT. MONTEVIDEO – AHORA</li>
      </ul>
    </nav>
  </div>
</header>"""


def visor(titulo):
    return f"""<dialog class="visor" id="visor" aria-label="Visor de imágenes de {e(titulo)}">
  <div class="visor-cab">
    <span class="visor-cont" id="visor-cont" aria-live="polite"></span>
    <button class="visor-btn" type="button" id="visor-cerrar">Cerrar <span aria-hidden="true">✕</span></button>
  </div>
  <figure><img id="visor-img" alt=""><figcaption id="visor-pie"></figcaption></figure>
  <button class="visor-btn visor-ant" type="button" id="visor-ant" aria-label="Imagen anterior">←</button>
  <button class="visor-btn visor-sig" type="button" id="visor-sig" aria-label="Imagen siguiente">→</button>
</dialog>"""


def pie(base, ver):
    return f"""<footer class="pie">
  <div class="envoltura">
    <b>Fundido a negro.</b>
    <span>© 2026 {AUTOR}. Montevideo, Uruguay.</span>
  </div>
</footer>
<script src="{base}js/comun.js?v={ver}" defer></script>"""


def galeria(fotos, base, prefijo):
    """Miniaturas que abren el visor accesible (js/comun.js)."""
    items = []
    for n, f in enumerate(fotos, 1):
        an, al = medidas_jpg(f["src"])
        items.append(
            f'<li><button type="button" data-grande="{base}{e(f["src"])}" data-alt="{e(f["alt"])}" '
            f'aria-label="{n:02d}. Ampliar {prefijo.lower()}: {e(f["alt"])}">'
            f'<img src="{base}{e(f["src"])}" alt="" width="{an}" height="{al}" loading="lazy" decoding="async">'
            f'<span class="n" aria-hidden="true">{n:02d}</span></button></li>')
    return f'<ul class="galeria">{"".join(items)}</ul>'


def descargas(lista, base):
    items = "".join(
        f'<li><a href="{base}{e(d["href"])}" download>{e(d["titulo"])}'
        f'<small>{e(d.get("detalle", ""))}</small></a></li>' for d in lista)
    return f'<ul class="descargas">{items}</ul>'


def compartir(url, titulo):
    return (f'<button class="boton linea" type="button" id="compartir" data-url="{url}" '
            f'data-titulo="{e(titulo)}">Compartir enlace</button>'
            f'<input class="campo-enlace" id="enlace-obra" type="text" value="{url}" readonly '
            f'aria-label="Enlace de esta página" hidden>'
            f'<span class="estado" id="estado-compartir" role="status" aria-live="polite"></span>')


# Carpetas que existen en la computadora de trabajo pero no son páginas del sitio:
# no entran en el sitemap ni las procesan seo.py ni optimizar_imagenes.py.
CARPETAS_FUERA_DEL_SITIO = {"cuaderno-vista-previa", "ediciones-manuales-respaldo", "pruebas", "node_modules", "docs"}


def escribir_sitemap():
    """Sitemap con la portada y todas las páginas generadas (sin las de redirección)."""
    urls = [f"{SITIO}/"]
    excluidas = {"xunniverse", "herramientas", "datos", "css", "js", "img", ".git"} | CARPETAS_FUERA_DEL_SITIO
    for pagina in sorted(RAIZ.glob("*/**/index.html")):
        if pagina.relative_to(RAIZ).parts[0] in excluidas:
            continue
        if True:
            if re.search(r'<meta name="robots" content="[^"]*noindex', pagina.read_text(encoding="utf-8")):
                continue
            ruta = pagina.parent.relative_to(RAIZ).as_posix()
            urls.append(f"{SITIO}/{ruta}/")
    urls.append(f"{SITIO}/xunniverse/")
    urls.append(f"{SITIO}/xunniverse/reglas.html")
    mapa = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    mapa += [f"  <url><loc>{u}</loc></url>" for u in urls]
    mapa.append("</urlset>\n")
    (RAIZ / "sitemap.xml").write_text("\n".join(mapa), encoding="utf-8")
    print(f"escrito sitemap.xml ({len(urls)} direcciones)")


def actualizar_versiones_portada():
    """Pone en index.html la huella de cada CSS/JS/datos que carga (?v=...),
    para que el navegador baje la versión nueva cuando un archivo cambia."""
    indice = RAIZ / "index.html"
    html = indice.read_text(encoding="utf-8")

    def huella(m):
        ruta = m.group(2)
        if not (RAIZ / ruta).is_file():
            return m.group(0)
        return f'{m.group(1)}="{ruta}?v={version(ruta)}"'

    nuevo = re.sub(r'(href|src)="((?:css|js|datos|fuera-de-guion)/[^"?]+\.(?:css|js)|descubrimientos\.js)\?v=[^"]*"', huella, html)
    if nuevo != html:
        indice.write_text(nuevo, encoding="utf-8")
        print("actualizadas las versiones de CSS y JS en index.html")
