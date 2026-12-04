#!/usr/bin/env python3
"""Genera las páginas de obra y el catálogo a partir de datos/cortos.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_obras.py

Escribe:
  - obra/<slug>/index.html   una página por cortometraje
  - obra/index.html          redirige al catálogo de la portada
  - index.html               solo el bloque entre <!-- CATALOGO:INICIO --> y <!-- CATALOGO:FIN -->
  - sitemap.xml

No necesita dependencias externas: solo la biblioteca estándar de Python 3.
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
FUENTES = ("https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,500;0,600;"
           "0,800;0,900;1,400&family=Courier+Prime:ital,wght@0,400;0,700;1,400&display=swap")


def e(t):
    return escape(str(t), quote=True)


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


def video_embed(url, titulo):
    """Devuelve el reproductor para YouTube, Vimeo o .mp4; si no, un enlace."""
    yt = re.search(r"(?:youtu\.be/|v=|embed/|shorts/)([\w-]{11})", url)
    vm = re.search(r"vimeo\.com/(?:video/)?(\d+)", url)
    if yt:
        src = f"https://www.youtube-nocookie.com/embed/{yt.group(1)}"
    elif vm:
        src = f"https://player.vimeo.com/video/{vm.group(1)}"
    elif url.lower().endswith((".mp4", ".webm")):
        return (f'<div class="video"><video controls preload="none" src="../../{e(url)}">'
                f'<a href="../../{e(url)}">Descargar el video</a></video></div>')
    else:
        return (f'<p><a class="boton" href="{e(url)}" target="_blank" rel="noopener">'
                f'Ver {e(titulo)}<span class="sr"> (se abre en otra pestaña)</span></a></p>')
    return (f'<div class="video"><iframe src="{e(src)}" title="{e(titulo)}" loading="lazy" '
            f'allow="encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe></div>')


def rol_schema(participacion):
    p = participacion.lower()
    roles = {}
    if "guion" in p:
        roles["author"] = {"@type": "Person", "name": AUTOR}
    if "dirección" in p.replace("dirección de sonido", ""):
        roles["director"] = {"@type": "Person", "name": AUTOR}
    if not roles:
        roles["creator"] = {"@type": "Person", "name": AUTOR}
    return roles


def descripcion_corta(texto, maximo=155):
    if len(texto) <= maximo:
        return texto
    corte = texto[:maximo].rsplit(" ", 1)[0].rstrip(",;:")
    return corte + "…"


ADJETIVOS = {"ficción": "de ficción", "experimental": "experimental", "documental": "documental",
             "animación": "de animación"}


def genero_texto(c):
    """«Cortometraje de ficción», «Cortometraje experimental» o solo «Cortometraje»."""
    g = c["genero"].strip().lower()
    if not g:
        return c["formato"]
    return f"{c['formato']} {ADJETIVOS.get(g, 'de ' + g)}"


def miniatura_afiche(c, clase=""):
    """Afiche, o el fotograma con el título encima si no hay afiche."""
    if c.get("afiche"):
        a = c["afiche"]
        return (f'<img src="{{base}}{e(a["src"])}" alt="{e(a["alt"])}" width="{a["ancho"]}" '
                f'height="{a["alto"]}"{clase}>')
    s = c["portada_sin_afiche"]
    ancho, alto = medidas_jpg(s["src"])
    return (f'<img src="{{base}}{e(s["src"])}" alt="" width="{ancho}" height="{alto}" '
            f'style="object-position:{e(s["foco"])}"{clase}>')


# ---------------------------------------------------------------- página de obra
def pagina(slug, c, anterior, siguiente, datos):
    base = "../../"
    url = f"{SITIO}/obra/{slug}/"
    foto_og = c["fotogramas"][0]
    og_ancho, og_alto = medidas_jpg(foto_og["src"])
    titulo_doc = f"{c['titulo']} ({c['anio']}) · {c['formato']} · {AUTOR}"
    desc = descripcion_corta(c["sinopsis"])

    # JSON-LD
    ld = {
        "@context": "https://schema.org",
        "@type": "Movie",
        "name": c["titulo"],
        "url": url,
        "dateCreated": c["anio"],
        "description": c["sinopsis"],
        "image": [f"{SITIO}/{(c['afiche'] or {}).get('src') or foto_og['src']}"],
        "inLanguage": "es",
        "countryOfOrigin": {"@type": "Country", "name": "Uruguay"},
    }
    if c["genero"]:
        ld["genre"] = c["genero"]
    ld.update(rol_schema(c["participacion"]))
    if c["premios"]:
        ld["award"] = [f"{p['premio']}, {p['festival']} ({p['anio']})" for p in c["premios"]]
    if c.get("trailer"):
        ld["trailer"] = {"@type": "VideoObject", "name": f"Tráiler de {c['titulo']}",
                         "embedUrl": c["trailer"], "thumbnailUrl": f"{SITIO}/{foto_og['src']}",
                         "uploadDate": c["anio"]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")

    # Afiche
    if c.get("afiche"):
        a = c["afiche"]
        afiche = (f'<figure class="afiche"><img src="{base}{e(a["src"])}" alt="{e(a["alt"])}" '
                  f'width="{a["ancho"]}" height="{a["alto"]}" fetchpriority="high"></figure>')
    else:
        s = c["portada_sin_afiche"]
        an, al = medidas_jpg(s["src"])
        afiche = (f'<figure class="afiche sin" style="--foco:{e(s["foco"])}"><img src="{base}{e(s["src"])}" '
                  f'alt="{e(s["alt"])}" width="{an}" height="{al}" fetchpriority="high">'
                  f'<span aria-hidden="true">{e(c["titulo"])}</span></figure>')

    # Ficha técnica
    filas = [("Año", c["anio"]), ("Formato", c["formato"])]
    if c["genero"]:
        filas.append(("Género", c["genero"]))
    filas.append(("Participación", c["participacion"]))
    if c.get("realizado_para"):
        filas.append(("Realizado para", c["realizado_para"][0].upper() + c["realizado_para"][1:]))
    ficha = "".join(f"<dt>{e(k)}</dt><dd>{e(v)}</dd>" for k, v in filas)

    distincion = ""
    if c["premios"]:
        n = len(c["premios"])
        distincion = f'<p class="distincion">{n} reconocimiento{"s" if n > 1 else ""}</p>'

    bloques = []

    if c.get("trailer"):
        bloques.append(("carbon", "Tráiler", "trailer", video_embed(c["trailer"], f"Tráiler de {c['titulo']}")))

    if c["premios"]:
        items = "".join(
            f'<li><span class="anio">{e(p["anio"])}</span><div><b>{e(p["premio"])}</b>'
            f'<span class="fest">{e(p["festival"])}</span></div></li>' for p in c["premios"])
        bloques.append(("", "Reconocimientos", "reconocimientos", f'<ul class="premios">{items}</ul>'))

    def galeria(fotos, prefijo):
        items = []
        for n, f in enumerate(fotos, 1):
            an, al = medidas_jpg(f["src"])
            items.append(
                f'<li><button type="button" data-grande="{base}{e(f["src"])}" data-alt="{e(f["alt"])}" '
                f'aria-label="Ampliar {prefijo.lower()} {n}: {e(f["alt"])}">'
                f'<img src="{base}{e(f["src"])}" alt="" width="{an}" height="{al}" loading="lazy" decoding="async">'
                f'<span class="n" aria-hidden="true">{n:02d}</span></button></li>')
        return f'<ul class="galeria">{"".join(items)}</ul>'

    bloques.append(("carbon", "Fotogramas", "fotogramas", galeria(c["fotogramas"], "Fotograma")))

    if c.get("completo"):
        bloques.append(("", "Ver el cortometraje", "completo", video_embed(c["completo"], c["titulo"])))

    if c.get("detras"):
        bloques.append(("", "Detrás de escena", "detras", galeria(c["detras"], "Foto de rodaje")))

    if c.get("anecdotas"):
        parrafos = "".join(f"<p>{e(p)}</p>" for p in c["anecdotas"])
        bloques.append(("", "Anécdotas", "anecdotas", f'<div class="texto">{parrafos}</div>'))

    creditos = "".join(
        f'<li><span class="rol">{e(x["rol"])}</span><span class="nombre">{e(x["nombre"])}</span></li>'
        for x in c["creditos"])
    bloques.append(("carbon", "Créditos", "creditos", f'<ul class="creditos">{creditos}</ul>'))

    if c.get("descargables"):
        items = "".join(
            f'<li><a href="{base}{e(d["href"])}" download>{e(d["titulo"])}'
            f'<small>{e(d.get("detalle", ""))}</small></a></li>' for d in c["descargables"])
        bloques.append(("", "Descargables", "descargables", f'<ul class="descargas">{items}</ul>'))

    html_bloques = "\n".join(
        f'<section class="bloque {cl}" aria-labelledby="t-{ide}"><div class="envoltura">'
        f'<h2 class="bloque-t" id="t-{ide}">{e(t)}</h2>{cuerpo}</div></section>'
        for cl, t, ide, cuerpo in bloques)

    def enlace_entre(s, rotulo):
        o = datos[s]
        return (f'<a href="../{s}/">{miniatura_afiche(o).replace("{base}", base)}'
                f'<span><small>{rotulo}</small><b>{e(o["titulo"])}</b></span></a>')

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo_doc)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
<link rel="canonical" href="{url}">
<meta property="og:type" content="video.movie">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(c['titulo'])} ({e(c['anio'])}) · {e(genero_texto(c))}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITIO}/{e(foto_og['src'])}">
<meta property="og:image:width" content="{og_ancho}">
<meta property="og:image:height" content="{og_alto}">
<meta property="og:image:alt" content="{e(foto_og['alt'])}">
<meta property="video:release_date" content="{e(c['anio'])}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="{FUENTES}" rel="stylesheet">
<link rel="stylesheet" href="{base}css/obra.css?v={datos['_version']}">
<script type="application/ld+json">
{ld_json}
</script>
</head>
<body>
<a class="saltar" href="#contenido">Saltar al contenido</a>
<header class="barra">
  <div class="envoltura barra-in">
    <a class="firma" href="{base}">Gonzalo <i>Palomeque</i></a>
    <nav aria-label="Principal">
      <button class="boton-menu" id="boton-menu" type="button" aria-expanded="false" aria-controls="menu"><span class="hamb" aria-hidden="true"></span><span id="boton-menu-txt">Menú</span></button>
      <ul class="menu" id="menu">
        <li><a href="{base}#obra" aria-current="true">Obra</a></li>
        <li><a href="{base}#desarrollo">En desarrollo</a></li>
        <li><a href="{base}#juegos">Xunniverse</a></li>
        <li><a href="{base}#servicios">Servicios</a></li>
        <li><a href="{base}#descubriendo">Descubriendo</a></li>
        <li><a href="{base}#sobre-mi">Sobre mí</a></li>
        <li><a class="menu-cta" href="{base}#contacto">Contacto</a></li>
        <li class="menu-pie" aria-hidden="true">EXT. MONTEVIDEO – AHORA</li>
      </ul>
    </nav>
  </div>
</header>

<main id="contenido" tabindex="-1">
<div class="envoltura volver"><a href="{base}#obra">← Volver al catálogo</a></div>

<article>
<header class="obra-cab">
  <div class="envoltura">
    {afiche}
    <div>
      <p class="rotulo">{e(genero_texto(c))} · {e(c['anio'])}</p>
      <h1 class="obra-titulo">{e(c['titulo'])}</h1>
      {distincion}
      <dl class="ficha-tecnica">{ficha}</dl>
      <p class="sinopsis">{e(c['sinopsis'])}</p>
      <div class="acciones">
        <button class="boton linea" type="button" id="compartir" data-url="{url}" data-titulo="{e(c['titulo'])} · {AUTOR}">Compartir enlace</button>
        <input class="campo-enlace" id="enlace-obra" type="text" value="{url}" readonly aria-label="Enlace de esta página" hidden>
        <span class="estado" id="estado-compartir" role="status" aria-live="polite"></span>
      </div>
    </div>
  </div>
</header>

{html_bloques}
</article>

<nav class="envoltura" aria-label="Otros cortometrajes">
  <div class="entre">
    {enlace_entre(anterior, "Anterior")}
    {enlace_entre(siguiente, "Siguiente")}
  </div>
  <p class="al-catalogo"><a class="boton" href="{base}#obra">Volver al catálogo</a></p>
</nav>
</main>

<dialog class="visor" id="visor" aria-label="Visor de imágenes de {e(c['titulo'])}">
  <div class="visor-cab">
    <span class="visor-cont" id="visor-cont" aria-live="polite"></span>
    <button class="visor-btn" type="button" id="visor-cerrar">Cerrar <span aria-hidden="true">✕</span></button>
  </div>
  <figure><img id="visor-img" alt=""><figcaption id="visor-pie"></figcaption></figure>
  <button class="visor-btn visor-ant" type="button" id="visor-ant" aria-label="Imagen anterior">←</button>
  <button class="visor-btn visor-sig" type="button" id="visor-sig" aria-label="Imagen siguiente">→</button>
</dialog>

<footer class="pie">
  <div class="envoltura">
    <b>Fundido a negro.</b>
    <span>© 2026 {AUTOR}. Montevideo, Uruguay.</span>
  </div>
</footer>
<script src="{base}js/obra.js?v={datos['_version']}" defer></script>
</body>
</html>
"""


# ---------------------------------------------------------------- catálogo (portada)
def catalogo(orden, cortos):
    destacado = next(s for s in orden if cortos[s].get("destacado"))
    d = cortos[destacado]
    premios = "".join(
        f'<li><span class="anio">{e(p["anio"])}</span> <b>{e(p["premio"])}</b> '
        f'<span class="fest">{e(p["festival"])}</span></li>' for p in d["premios"])
    a = d["afiche"]
    bloque = f"""<!-- CATALOGO:INICIO (generado por herramientas/generar_obras.py; no editar a mano) -->
    <article class="destacada" aria-labelledby="destacada-t">
      <a class="destacada-afiche" href="obra/{destacado}/" tabindex="-1" aria-hidden="true"><img src="{e(a['src'])}" alt="" width="{a['ancho']}" height="{a['alto']}" loading="lazy"></a>
      <div class="destacada-texto">
        <p class="destacada-rot">Obra destacada · {e(genero_texto(d))} · {e(d['anio'])}</p>
        <h3 class="destacada-titulo" id="destacada-t"><a href="obra/{destacado}/">{e(d['titulo'])}</a></h3>
        <p class="destacada-rol">{e(d['participacion'])}</p>
        <ul class="destacada-premios" aria-label="Reconocimientos">{premios}</ul>
        <p class="destacada-sinopsis">{e(d['sinopsis'])}</p>
        <a class="boton" href="obra/{destacado}/">Ver la obra<span class="sr">: {e(d['titulo'])}</span></a>
      </div>
    </article>
    <h3 class="cartelera-t">También en cartelera</h3>
    <ul class="carteles">"""
    for s in orden:
        if s == destacado:
            continue
        c = cortos[s]
        if c.get("afiche"):
            # El título ya está en la tarjeta: el afiche es decorativo dentro del enlace.
            marco = re.sub(r'alt="[^"]*"', 'alt=""', miniatura_afiche(c, ' loading="lazy"').replace("{base}", ""))
        else:
            marco = (miniatura_afiche(c, ' loading="lazy"').replace("{base}", "")
                     + f'<span class="sin-afiche" aria-hidden="true"><b>{e(c["titulo"])}</b></span>')
        bloque += f"""
      <li><a class="cartel" href="obra/{s}/">
        <span class="marco">{marco}</span>
        <span class="cartel-anio">{e(c['anio'])}</span>
        <h4>{e(c['titulo'])}</h4>
        <p>{e(genero_texto(c))}. {e(c['participacion'])}. <span class="ver" aria-hidden="true">Ver la obra →</span></p>
      </a></li>"""
    bloque += """
    </ul>
    <!-- CATALOGO:FIN -->"""
    return bloque


def main():
    fuente = json.loads((RAIZ / "datos/cortos.json").read_text(encoding="utf-8"))
    orden, cortos = fuente["orden"], fuente["cortos"]
    # Versión estable: depende del contenido de los datos, del CSS y del JS.
    h = hashlib.sha1()
    for p in ("datos/cortos.json", "css/obra.css", "js/obra.js"):
        h.update((RAIZ / p).read_bytes())
    version = h.hexdigest()[:8]
    datos = dict(cortos, _version=version)

    for i, slug in enumerate(orden):
        anterior = orden[i - 1]
        siguiente = orden[(i + 1) % len(orden)]
        destino = RAIZ / "obra" / slug / "index.html"
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(pagina(slug, cortos[slug], anterior, siguiente, datos), encoding="utf-8")
        print("escrito", destino.relative_to(RAIZ))

    (RAIZ / "obra/index.html").write_text(f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Obra realizada · {AUTOR}</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{SITIO}/#obra">
<meta http-equiv="refresh" content="0; url=../#obra">
</head>
<body style="background:#000;color:#F1EEE8;font-family:sans-serif">
<p><a href="../#obra" style="color:#F1EEE8">Ir al catálogo de obra realizada</a></p>
</body>
</html>
""", encoding="utf-8")
    print("escrito obra/index.html")

    indice = RAIZ / "index.html"
    texto = indice.read_text(encoding="utf-8")
    patron = re.compile(r"<!-- CATALOGO:INICIO.*?<!-- CATALOGO:FIN -->", re.S)
    if not patron.search(texto):
        raise SystemExit("No encontré las marcas CATALOGO:INICIO / CATALOGO:FIN en index.html")
    texto = patron.sub(lambda m: catalogo(orden, cortos), texto)
    indice.write_text(texto, encoding="utf-8")
    print("actualizado index.html (catálogo)")

    urls = [f"{SITIO}/"] + [f"{SITIO}/obra/{s}/" for s in orden] + [f"{SITIO}/xunniverse/"]
    mapa = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    mapa += [f"  <url><loc>{u}</loc></url>" for u in urls]
    mapa.append("</urlset>\n")
    (RAIZ / "sitemap.xml").write_text("\n".join(mapa), encoding="utf-8")
    print("escrito sitemap.xml")


if __name__ == "__main__":
    main()
