#!/usr/bin/env python3
"""Arma la sección «Cuaderno de guionista» (cuaderno/) a partir de artículos en Markdown.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_cuaderno.py                 publica: escribe cuaderno/
    python3 herramientas/generar_cuaderno.py --vista-previa  además arma cuaderno-vista-previa/
                                                             con borradores, ejemplos y artículos
                                                             con fecha futura (no se sube a GitHub)

Fuentes:
    contenido/cuaderno/articulos/*.md   los artículos (uno por archivo)
    contenido/cuaderno/ejemplos/*.md    ejemplos de formato: NUNCA se publican
    datos/cuaderno.json                 nombre, textos de la portada y categorías
    img/cuaderno/<artículo>/            imágenes de cada artículo

Todo lo que hay dentro de cuaderno/ se borra y se vuelve a escribir: no guardes nada ahí.
Instrucciones completas: contenido/cuaderno/LEEME.md
Solo usa la biblioteca estándar de Python (Pillow es opcional, para la imagen para compartir).
"""
import datetime as dt
import json
import math
import re
import shutil
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (AUTOR, OG_POR_DEFECTO, RAIZ, SITIO, cabecera, cabeza_comun, compartir, e,  # noqa: E402
                   escribir_sitemap, fecha_larga, medidas_jpg, pie, version)
from markdown_simple import Markdown, slug as slugificar, texto_plano  # noqa: E402

CARPETA = "cuaderno"
FUENTE = RAIZ / "contenido" / "cuaderno"
CONF = RAIZ / "datos" / "cuaderno.json"
OBLIGATORIOS = ("titulo", "fecha", "categoria")
RESERVADOS = {"categoria", "datos.js", "feed.xml"}
SALIDA = CARPETA          # carpeta que se está escribiendo (cambia en la vista previa)


class ErrorDeArticulo(Exception):
    pass


# ================================================================ lectura
def leer_encabezado(texto, archivo):
    """Separa el encabezado (entre dos líneas ---) del cuerpo del artículo."""
    texto = texto.lstrip("﻿")
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", texto, re.S)
    if not m:
        raise ErrorDeArticulo(f"{archivo}: falta el encabezado entre dos líneas «---» al principio del archivo.")
    datos, clave = {}, None
    for n, ln in enumerate(m.group(1).split("\n"), 2):
        if not ln.strip() or ln.lstrip().startswith("#"):
            continue
        lista = re.match(r"^\s+-\s+(.*)$", ln) or (re.match(r"^-\s+(.*)$", ln) if clave and isinstance(datos.get(clave), list) else None)
        if lista and clave:
            datos[clave].append(limpiar(lista.group(1)))
            continue
        par = re.match(r"^([A-Za-zÁÉÍÓÚáéíóúñ_]+)\s*:\s*(.*)$", ln)
        if not par:
            raise ErrorDeArticulo(f"{archivo}, línea {n}: no entiendo «{ln.strip()}». Cada línea del encabezado es «campo: valor».")
        clave, valor = par.group(1).lower(), par.group(2).strip()
        if valor == "":
            datos[clave] = []          # puede seguir una lista con guiones
        elif valor.startswith("[") and valor.endswith("]"):
            datos[clave] = [limpiar(x) for x in valor[1:-1].split(",") if x.strip()]
        else:
            datos[clave] = limpiar(valor)
    return datos, m.group(2)


def limpiar(v):
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        v = v[1:-1]
    return v


def como_lista(v):
    if isinstance(v, list):
        return [x for x in v if x]
    return [x.strip() for x in str(v or "").split(",") if x.strip()]


def es_si(v):
    return str(v).strip().lower() in ("true", "sí", "si", "yes", "1")


def medidas(ruta):
    p = RAIZ / ruta
    if p.suffix.lower() in (".jpg", ".jpeg"):
        return medidas_jpg(ruta)
    if p.suffix.lower() == ".png":
        with open(p, "rb") as f:
            cab = f.read(24)
        return struct.unpack(">II", cab[16:24])
    return None, None


def hoy():
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime.now(ZoneInfo("America/Montevideo")).date()
    except Exception:  # sin base de zonas horarias (algunos Windows)
        return dt.date.today()


def cargar_conf():
    conf = json.loads(CONF.read_text(encoding="utf-8"))
    conf["por_nombre"] = {slugificar(c["nombre"]): c for c in conf["categorias"]}
    return conf


def leer_articulo(archivo, conf, avisos):
    datos, cuerpo = leer_encabezado(archivo.read_text(encoding="utf-8"), archivo.name)
    rel = archivo.relative_to(RAIZ).as_posix()
    falta = [c for c in OBLIGATORIOS if not datos.get(c)]
    if falta:
        raise ErrorDeArticulo(f"{rel}: faltan campos obligatorios: {', '.join(falta)}.")
    try:
        fecha = dt.date.fromisoformat(str(datos["fecha"]))
    except ValueError:
        raise ErrorDeArticulo(f"{rel}: la fecha «{datos['fecha']}» tiene que escribirse AAAA-MM-DD (por ejemplo 2026-12-04).")
    cat = conf["por_nombre"].get(slugificar(datos["categoria"]))
    if not cat:
        nombres = ", ".join(c["nombre"] for c in conf["categorias"])
        raise ErrorDeArticulo(f"{rel}: la categoría «{datos['categoria']}» no existe. Usá una de: {nombres} "
                              "(o agregala en datos/cuaderno.json).")
    slug = slugificar(datos.get("slug") or re.sub(r"^\d{4}-\d{2}-\d{2}-", "", archivo.stem))
    if slug in RESERVADOS:
        raise ErrorDeArticulo(f"{rel}: «{slug}» es una dirección reservada; elegí otro nombre de archivo o «slug».")
    estado = str(datos.get("estado", "publicado")).strip().lower()
    if archivo.parent.name == "ejemplos":
        estado = "ejemplo"
    if estado not in ("publicado", "borrador", "ejemplo"):
        raise ErrorDeArticulo(f"{rel}: «estado» puede ser publicado o borrador (no «{estado}»).")

    def resolver(src):
        if src.startswith(("http://", "https://")):
            return src, None, None
        ruta = f"img/cuaderno/{slug}/{src}" if "/" not in src else src.lstrip("/")
        if not (RAIZ / ruta).is_file():
            raise ErrorDeArticulo(f"{rel}: no encuentro la imagen «{src}» (busqué {ruta}).")
        an, al = medidas(ruta)
        return "../../" + ruta, an, al

    md = Markdown(resolver, lambda m: avisos.append(f"{rel}: {m}"))
    html = md.convertir(cuerpo)
    texto = texto_plano(cuerpo)
    palabras = len(texto.split())
    minutos = int(datos["lectura"]) if str(datos.get("lectura", "")).isdigit() else max(1, math.ceil(palabras / conf.get("palabras_por_minuto", 200)))

    imagen = None
    if datos.get("imagen"):
        src, an, al = resolver(datos["imagen"])
        alt = datos.get("imagen_alt", "")
        if not alt:
            avisos.append(f"{rel}: la imagen principal no tiene «imagen_alt» (texto alternativo).")
        imagen = {"src": src, "ruta": src.replace("../../", "", 1) if not src.startswith("http") else src,
                  "ancho": an, "alto": al, "alt": alt, "pie": datos.get("imagen_pie", "")}

    resumen = datos.get("resumen") or datos.get("subtitulo") or recortar(texto, 155)
    etiquetas = [(t, slugificar(t)) for t in como_lista(datos.get("etiquetas"))]
    actualizado = None
    if datos.get("actualizado"):
        try:
            actualizado = dt.date.fromisoformat(str(datos["actualizado"]))
        except ValueError:
            avisos.append(f"{rel}: «actualizado» no tiene formato AAAA-MM-DD; lo ignoro.")
    return {
        "archivo": rel, "slug": slug, "titulo": datos["titulo"], "subtitulo": datos.get("subtitulo", ""),
        "fecha": fecha, "actualizado": actualizado, "categoria": cat, "etiquetas": etiquetas, "imagen": imagen,
        "resumen": resumen, "html": html, "texto": texto, "palabras": palabras, "minutos": minutos,
        "relacionados": [slugificar(x) for x in como_lista(datos.get("relacionados"))],
        "destacado": es_si(datos.get("destacado", "")), "estado": estado,
        "autor": datos.get("autor") or AUTOR,
    }


def json_ld(datos):
    return json.dumps(datos, ensure_ascii=False, indent=1).replace("</", "<\\/")


def recortar(texto, maximo):
    if len(texto) <= maximo:
        return texto
    return texto[:maximo].rsplit(" ", 1)[0].rstrip(",;:.") + "…"


def cargar(vista_previa):
    conf = cargar_conf()
    archivos = sorted((FUENTE / "articulos").glob("*.md"))
    if vista_previa:
        archivos += sorted((FUENTE / "ejemplos").glob("*.md"))
    avisos, errores, arts = [], [], []
    for a in archivos:
        if a.name.startswith(("_", ".")):
            continue
        try:
            arts.append(leer_articulo(a, conf, avisos))
        except ErrorDeArticulo as err:
            errores.append(str(err))
    hoy_ = hoy()
    for x in arts:
        x["programado"] = x["fecha"] > hoy_
    if not vista_previa:
        arts = [x for x in arts if x["estado"] == "publicado" and not x["programado"]]
    vistos = {}
    for x in arts:
        if x["slug"] in vistos:
            errores.append(f"{x['archivo']} y {vistos[x['slug']]} tienen la misma dirección «{x['slug']}». "
                           "Cambiá el nombre de uno de los archivos o poné un «slug» distinto.")
        vistos[x["slug"]] = x["archivo"]
    arts.sort(key=lambda x: (x["fecha"], x["titulo"]), reverse=True)
    return conf, arts, avisos, errores


# ================================================================ relaciones
def relacionados(art, arts, n=3):
    por_slug = {x["slug"]: x for x in arts}
    elegidos = [por_slug[s] for s in art["relacionados"] if s in por_slug and s != art["slug"]]
    mis_tags = {t[1] for t in art["etiquetas"]}

    def puntaje(x):
        return (2 * len(mis_tags & {t[1] for t in x["etiquetas"]}) + (x["categoria"] is art["categoria"]), x["fecha"])
    resto = sorted((x for x in arts if x is not art and x not in elegidos), key=puntaje, reverse=True)
    elegidos += [x for x in resto if puntaje(x)[0] > 0]
    return elegidos[:n]


def elegir_destacado(conf, arts):
    if not arts:
        return None
    pedido = slugificar(conf.get("destacado") or "") if conf.get("destacado") else ""
    for x in arts:
        if x["slug"] == pedido:
            return x
    return next((x for x in arts if x["destacado"]), arts[0])


# ================================================================ piezas HTML
def cabeza(titulo, desc, url, og, base, ver, tipo="website", extra="", previa=False):
    og_src, og_an, og_al, og_alt = og
    og_url = og_src if og_src.startswith("http") else f"{SITIO}/{og_src}"
    dims = (f'<meta property="og:image:width" content="{og_an}">\n'
            f'<meta property="og:image:height" content="{og_al}">\n') if og_an else ""
    robots = '<meta name="robots" content="noindex">\n' if previa else ""
    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
{robots}<link rel="canonical" href="{url}">
<link rel="alternate" type="application/rss+xml" title="Cuaderno de guionista" href="{SITIO}/{CARPETA}/feed.xml">
<meta property="og:type" content="{tipo}">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{e(og_url)}">
{dims}<meta property="og:image:alt" content="{e(og_alt)}">
<meta name="twitter:card" content="summary_large_image">
{extra}{cabeza_comun(base, ["cuaderno.css"], ver)}
</head>
<body>
{aviso_previa() if previa else ""}{cabecera(base, "cuaderno")}"""


def aviso_previa():
    return ('<p class="cdg-previa" role="note"><b>Vista previa local.</b> Incluye borradores, ejemplos y artículos '
            'programados. Nada de esto se publica.</p>\n')


def etiqueta_estado(x):
    if x["estado"] == "ejemplo":
        return '<span class="cdg-marca">Ejemplo · no se publica</span>'
    if x["estado"] == "borrador":
        return '<span class="cdg-marca">Borrador</span>'
    if x.get("programado"):
        return f'<span class="cdg-marca">Programado · {e(fecha_larga(x["fecha"].isoformat()))}</span>'
    return ""


def fecha_html(x):
    return f'<time datetime="{x["fecha"].isoformat()}">{fecha_larga(x["fecha"].isoformat())}</time>'


def img_html(im, base, cls="", carga="lazy", tam=""):
    src = im["src"] if im["src"].startswith("http") else base + im["ruta"]
    dims = f' width="{im["ancho"]}" height="{im["alto"]}"' if im["ancho"] else ""
    sizes = f' sizes="{tam}"' if tam else ""
    return f'<img class="{cls}" src="{e(src)}" alt="{e(im["alt"])}"{dims}{sizes} loading="{carga}" decoding="async">'


def tarjeta(x, base, h="h3", atributos=""):
    """Tarjeta de un artículo para listas. `base` lleva a la raíz del sitio."""
    url = f"{base}{SALIDA}/{x['slug']}/"
    imagen = (f'<a class="cdg-t-img" href="{url}" tabindex="-1" aria-hidden="true">{img_html(dict(x["imagen"], alt=""), base)}</a>'
              if x["imagen"] else "")
    sub = f'<p class="cdg-t-sub">{e(x["subtitulo"])}</p>' if x["subtitulo"] else ""
    return (f'<li{atributos}><article class="cdg-tarjeta{" con-img" if x["imagen"] else ""}">{imagen}'
            f'<div class="cdg-t-txt"><p class="cdg-kicker">{e(x["categoria"]["nombre"])} {etiqueta_estado(x)}</p>'
            f'<{h} class="cdg-t-titulo"><a href="{url}">{e(x["titulo"])}</a></{h}>{sub}'
            f'<p class="cdg-t-meta">{fecha_html(x)} · {x["minutos"]} min de lectura</p></div></article></li>')


def chips(cats_con, base_cat, activa, contar):
    """Navegación por categorías: enlaces reales (sirven sin JavaScript); en la portada el JS filtra sin recargar."""
    actual = ' aria-current="page"'
    todas = f'<a href="{base_cat}" data-cat=""{"" if activa else actual}>Todas <span>{contar(None)}</span></a>'
    items = "".join(
        f'<a href="{base_cat}categoria/{c["slug"]}/" data-cat="{c["slug"]}"{actual if activa == c["slug"] else ""}>'
        f'{e(c["nombre"])} <span>{contar(c)}</span></a>' for c in cats_con)
    return f'<nav class="cdg-cats" aria-label="Categorías">{todas}{items}</nav>'


def scripts(base, ver, datos=False):
    d = f'<script src="{base}{CARPETA}/datos.js?v={ver}" defer></script>\n' if datos else ""
    return f'{d}<script src="{base}js/cuaderno.js?v={ver}" defer></script>'


# ================================================================ páginas
def pagina_portada(conf, arts, ver, og, carpeta, previa):
    base = "../"
    url = f"{SITIO}/{CARPETA}/"
    titulo = f"{conf['nombre']} · {AUTOR}"
    dest = elegir_destacado(conf, arts)
    cab = f"""<header class="envoltura cdg-cab">
  <p class="slug">{e(conf['rotulo'])}</p>
  <h1 class="titulo">{e(conf['nombre'])}</h1>
  <p class="intro junta">{e(conf['intro'])}</p>
</header>"""
    if not arts:
        temas = "".join(f"<li>{e(c['nombre'])}</li>" for c in conf["categorias"])
        cuerpo = f"""<section class="envoltura cdg-vacio-sec" aria-labelledby="vacio-t">
  <h2 class="bloque-t" id="vacio-t">Publicaciones</h2>
  <p class="cdg-vacio-txt">{e(conf['vacio'])}</p>
  <p class="cdg-vacio-temas-t">Temas del cuaderno</p>
  <ul class="cdg-vacio-temas">{temas}</ul>
</section>"""
    else:
        im = dest["imagen"]
        dest_img = (f'<a class="cdg-d-img" href="{dest["slug"]}/" tabindex="-1" aria-hidden="true">'
                    f'{img_html(dict(im, alt=""), base, carga="eager", tam="(max-width: 860px) 100vw, 60vw")}</a>') if im else ""
        sub = f'<p class="cdg-d-sub">{e(dest["subtitulo"])}</p>' if dest["subtitulo"] else ""
        destacado = f"""<section class="envoltura cdg-dest" aria-labelledby="dest-t">
  <h2 class="sr" id="dest-t">Artículo destacado</h2>
  <article class="cdg-d{' con-img' if im else ''}">
    {dest_img}
    <div class="cdg-d-txt">
      <p class="cdg-kicker">Destacado · {e(dest['categoria']['nombre'])} {etiqueta_estado(dest)}</p>
      <h3 class="cdg-d-titulo"><a href="{dest['slug']}/">{e(dest['titulo'])}</a></h3>
      {sub}
      <p class="cdg-t-meta">{fecha_html(dest)} · {dest['minutos']} min de lectura</p>
      <p><a class="boton linea chico" href="{dest['slug']}/">Leer el artículo<span class="sr">: {e(dest['titulo'])}</span></a></p>
    </div>
  </article>
</section>"""
        cats_con = [c for c in conf["categorias"] if any(x["categoria"] is c for x in arts)]
        contar = lambda c: sum(1 for x in arts if c is None or x["categoria"] is c)  # noqa: E731
        lis = "".join(tarjeta(x, base, atributos=(
            f' data-slug="{x["slug"]}" data-cat="{x["categoria"]["slug"]}"'
            f' data-tags="{" ".join(t[1] for t in x["etiquetas"])}"' + (' data-dest="1" hidden' if x is dest else "")))
            for x in arts)
        lista = ""
        if len(arts) > 1:
            lista = f"""<section class="envoltura cdg-lista-sec" aria-labelledby="rec-t">
  <h2 class="bloque-t" id="rec-t">Publicaciones recientes</h2>
  <div class="cdg-herr">
    <div class="campo cdg-buscar" role="search"><label for="cdg-q">Buscar en el cuaderno</label><input type="search" id="cdg-q" autocomplete="off" placeholder="Título, tema o etiqueta"></div>
    {chips(cats_con, "./", None, contar)}
  </div>
  <p class="cdg-filtro-tag" id="cdg-tag" hidden></p>
  <p class="cdg-estado estado" id="cdg-estado" role="status" aria-live="polite"></p>
  <ol class="cdg-lista" id="cdg-lista" reversed>{lis}</ol>
  <p class="cdg-sin" id="cdg-sin" hidden>No hay artículos que coincidan. <button type="button" class="boton linea chico" id="cdg-limpiar">Ver todos</button></p>
</section>"""
        cuerpo = destacado + "\n" + lista
    ld = {"@context": "https://schema.org", "@type": "Blog", "name": conf["nombre"], "url": url,
          "inLanguage": "es", "author": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"},
          "blogPost": [{"@type": "BlogPosting", "headline": x["titulo"], "url": f"{SITIO}/{CARPETA}/{x['slug']}/",
                        "datePublished": x["fecha"].isoformat()} for x in arts[:20]]}
    extra = '<script type="application/ld+json">\n' + json_ld(ld) + '\n</script>\n'
    return f"""{cabeza(titulo, conf['intro'], url, og, base, ver, extra=extra, previa=previa)}
<main id="contenido" tabindex="-1">
{cab}
{cuerpo}
</main>
{pie(base, ver)}
{scripts(base, ver, datos=bool(arts)).replace(f"{CARPETA}/datos.js", f"{carpeta}/datos.js")}
</body>
</html>
"""


def pagina_categoria(conf, cat, arts, todos, ver, og, previa):
    base = "../../../"
    url = f"{SITIO}/{CARPETA}/categoria/{cat['slug']}/"
    titulo = f"{cat['nombre']} · {conf['nombre']} · {AUTOR}"
    desc = f"Artículos de {cat['nombre'].lower()} en el {conf['nombre']} de {AUTOR}."
    cats_con = [c for c in conf["categorias"] if any(x["categoria"] is c for x in todos)]
    contar = lambda c: sum(1 for x in todos if c is None or x["categoria"] is c)  # noqa: E731
    lis = "".join(tarjeta(x, base, h="h2") for x in arts)
    n = len(arts)
    return f"""{cabeza(titulo, desc, url, og, base, ver, previa=previa)}
<main id="contenido" tabindex="-1">
<header class="envoltura cdg-cab">
  <p class="volver"><a href="../../">← {e(conf['nombre'])}</a></p>
  <p class="slug">{e(conf['rotulo'])}</p>
  <h1 class="titulo">{e(cat['nombre'])}</h1>
  <p class="intro junta">{n} {"artículo" if n == 1 else "artículos"} en esta categoría.</p>
</header>
<section class="envoltura cdg-lista-sec" aria-label="Artículos de {e(cat['nombre'])}">
  <div class="cdg-herr">{chips(cats_con, "../../", cat['slug'], contar)}</div>
  <ol class="cdg-lista" reversed>{lis}</ol>
</section>
</main>
{pie(base, ver)}
</body>
</html>
"""


def pagina_articulo(conf, x, arts, ver, og_general, previa):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/{x['slug']}/"
    titulo = f"{x['titulo']} · {conf['nombre']}"
    im = x["imagen"]
    og = ((im["ruta"], im["ancho"], im["alto"], im["alt"] or x["titulo"]) if im else og_general)
    i = arts.index(x)
    mas_nuevo = arts[i - 1] if i > 0 else None
    mas_viejo = arts[i + 1] if i + 1 < len(arts) else None

    ld = {"@context": "https://schema.org", "@type": "BlogPosting", "headline": x["titulo"], "url": url,
          "mainEntityOfPage": url, "inLanguage": "es", "datePublished": x["fecha"].isoformat(),
          "dateModified": (x["actualizado"] or x["fecha"]).isoformat(),
          "author": {"@type": "Person", "name": x["autor"], "url": f"{SITIO}/"},
          "publisher": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"},
          "articleSection": x["categoria"]["nombre"], "wordCount": x["palabras"],
          "timeRequired": f"PT{x['minutos']}M", "description": x["resumen"],
          "isPartOf": {"@type": "Blog", "name": conf["nombre"], "url": f"{SITIO}/{CARPETA}/"}}
    if x["subtitulo"]:
        ld["alternativeHeadline"] = x["subtitulo"]
    if x["etiquetas"]:
        ld["keywords"] = ", ".join(t[0] for t in x["etiquetas"])
    if im:
        ld["image"] = im["src"] if im["src"].startswith("http") else f"{SITIO}/{im['ruta']}"
    meta_art = [f'<meta property="article:published_time" content="{x["fecha"].isoformat()}">',
                f'<meta property="article:author" content="{e(x["autor"])}">',
                f'<meta property="article:section" content="{e(x["categoria"]["nombre"])}">']
    if x["actualizado"]:
        meta_art.append(f'<meta property="article:modified_time" content="{x["actualizado"].isoformat()}">')
    meta_art += [f'<meta property="article:tag" content="{e(t[0])}">' for t in x["etiquetas"]]
    extra = ("\n".join(meta_art) + "\n" + '<script type="application/ld+json">\n'
             + json_ld(ld) + "\n</script>\n")

    portada = ""
    if im:
        cap = f"<figcaption>{e(im['pie'])}</figcaption>" if im["pie"] else ""
        portada = (f'<figure class="cdg-portada">{img_html(im, base, carga="eager", tam="(max-width: 1200px) 100vw, 1200px")}{cap}</figure>')
    sub = f'<p class="cdg-a-sub">{e(x["subtitulo"])}</p>' if x["subtitulo"] else ""
    actualizado = (f' · Actualizado el <time datetime="{x["actualizado"].isoformat()}">{fecha_larga(x["actualizado"].isoformat())}</time>'
                   if x["actualizado"] else "")
    tags = ""
    if x["etiquetas"]:
        tags = ('<ul class="cdg-tags" aria-label="Etiquetas">' + "".join(
            f'<li><a href="../?etiqueta={t[1]}">#{e(t[0])}</a></li>' for t in x["etiquetas"]) + "</ul>")
    rel = relacionados(x, arts)
    rel_html = ""
    if rel:
        rel_html = f"""<section class="cdg-rel" aria-labelledby="rel-t">
  <div class="envoltura">
    <h2 class="bloque-t" id="rel-t">Artículos relacionados</h2>
    <ul class="cdg-lista">{"".join(tarjeta(r, base) for r in rel)}</ul>
  </div>
</section>"""

    def vecino(o, rot):
        if not o:
            return "<span></span>"
        return f'<a href="../{o["slug"]}/"><span><small>{rot}</small><b>{e(o["titulo"])}</b></span></a>'
    entre = ""
    if mas_nuevo or mas_viejo:
        entre = f"""<nav class="envoltura entre cdg-entre" aria-label="Otros artículos">
  {vecino(mas_viejo, "← Artículo anterior")}
  {vecino(mas_nuevo, "Artículo siguiente →")}
</nav>"""
    return f"""{cabeza(titulo, x['resumen'], url, og, base, ver, "article", extra, previa)}
<div class="cdg-progreso" aria-hidden="true"><span id="cdg-progreso"></span></div>
<main id="contenido" tabindex="-1">
<article class="cdg-art">
  <header class="envoltura cdg-a-cab">
    <p class="volver"><a href="../">← {e(conf['nombre'])}</a></p>
    <p class="rotulo"><a href="../categoria/{x['categoria']['slug']}/">{e(x['categoria']['nombre'])}</a> {etiqueta_estado(x)}</p>
    <h1 class="cdg-a-titulo">{e(x['titulo'])}</h1>
    {sub}
    <p class="cdg-a-meta">Por {e(x['autor'])} · {fecha_html(x)}{actualizado} · <span>{x['minutos']} min de lectura</span></p>
  </header>
  {portada}
  <div class="cdg-prosa" id="cdg-prosa">
{x['html']}
  </div>
  <footer class="cdg-a-pie">
    {tags}
    <div class="acciones">{compartir(url, x['titulo'] + ' · ' + conf['nombre'])}</div>
  </footer>
</article>
{rel_html}
{entre}
</main>
{pie(base, ver)}
{scripts(base, ver)}
</body>
</html>
"""


def feed(conf, arts):
    """RSS con los últimos 20 artículos, para lectores de noticias."""
    from email.utils import format_datetime
    from html import escape as xe

    def fecha_rss(d):
        return format_datetime(dt.datetime(d.year, d.month, d.day, 12, tzinfo=dt.timezone(dt.timedelta(hours=-3))))
    items = "".join(f"""
  <item>
    <title>{xe(x['titulo'])}</title>
    <link>{SITIO}/{CARPETA}/{x['slug']}/</link>
    <guid>{SITIO}/{CARPETA}/{x['slug']}/</guid>
    <pubDate>{fecha_rss(x['fecha'])}</pubDate>
    <category>{xe(x['categoria']['nombre'])}</category>
    <description>{xe(x['resumen'])}</description>
  </item>""" for x in arts[:20])
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>{xe(conf['nombre'])} · {AUTOR}</title>
  <link>{SITIO}/{CARPETA}/</link>
  <description>{xe(conf['intro'])}</description>
  <language>es</language>{items}
</channel>
</rss>
"""


def datos_js(arts):
    """Índice para el buscador de la portada (título, temas y texto completo)."""
    filas = [{"s": x["slug"], "t": x["titulo"], "st": x["subtitulo"], "c": x["categoria"]["slug"],
              "cn": x["categoria"]["nombre"], "e": [t[1] for t in x["etiquetas"]], "en": [t[0] for t in x["etiquetas"]],
              "x": x["texto"][:8000]} for x in arts]
    return ("// Generado por herramientas/generar_cuaderno.py. No editar.\n"
            "window.CUADERNO = " + json.dumps(filas, ensure_ascii=False, separators=(",", ":")) + ";\n")


# ================================================================ imagen para compartir
def imagen_og():
    ruta = "img/cuaderno/og.jpg"
    alt = "Cuaderno de guionista, de Gonzalo Palomeque"
    if (RAIZ / ruta).exists():
        return (ruta, *medidas_jpg(ruta), alt)
    try:
        from PIL import Image, ImageDraw, ImageFont
        f = RAIZ / "herramientas/fuentes"
        negra = ImageFont.truetype(str(f / "Montserrat-Variable.ttf"), 112)
        negra.set_variation_by_name("Black")
        guion = ImageFont.truetype(str(f / "CourierPrime-Bold.ttf"), 28)
    except (ImportError, OSError):
        o = OG_POR_DEFECTO
        return (o["src"], o["ancho"], o["alto"], o["alt"])
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), (0, 0, 0))
    d = ImageDraw.Draw(img)
    hueso, rojo = (241, 238, 232), (215, 40, 31)
    d.rectangle((0, 0, W, 14), fill=rojo)
    d.text((72, 92), "INT. ESCRITORIO – NOCHE", font=guion, fill=(239, 91, 79))
    d.text((66, 150), "CUADERNO", font=negra, fill=hueso)
    d.text((66, 280), "DE GUIONISTA", font=negra, fill=hueso)
    d.line((72, 450, 560, 450), fill=rojo, width=3)
    d.text((72, 480), "Cine · Escritura · Guion · Personajes · Universos", font=guion, fill=hueso)
    d.text((72, 530), "GONZALO PALOMEQUE", font=guion, fill=(162, 157, 150))
    (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
    img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
    print("  creada", ruta)
    return (ruta, W, H, alt)


# ================================================================ principal
def escribir(conf, arts, carpeta, ver, og, previa):
    global SALIDA
    SALIDA = carpeta
    raiz = RAIZ / carpeta
    if raiz.exists():
        shutil.rmtree(raiz)       # todo se regenera: no quedan páginas huérfanas
    raiz.mkdir(parents=True)

    def w(rel, html):
        p = raiz / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(html, encoding="utf-8")
    w("index.html", pagina_portada(conf, arts, ver, og, carpeta, previa))
    for x in arts:
        w(f"{x['slug']}/index.html", pagina_articulo(conf, x, arts, ver, og, previa))
    for c in conf["categorias"]:
        de_cat = [x for x in arts if x["categoria"] is c]
        if de_cat:
            w(f"categoria/{c['slug']}/index.html", pagina_categoria(conf, c, de_cat, arts, ver, og, previa))
    w("datos.js", datos_js(arts))
    if not previa:
        w("feed.xml", feed(conf, arts))
    print(f"escrito {carpeta}/: portada, {len(arts)} artículo{'s' if len(arts) != 1 else ''} y "
          f"{len({x['categoria']['slug'] for x in arts})} categoría(s)")


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    previa = "--vista-previa" in argv
    ver = version("datos/cuaderno.json", "css/variables.css", "css/base.css", "css/componentes.css",
                  "css/cuaderno.css", "js/comun.js", "js/cuaderno.js", "herramientas/generar_cuaderno.py",
                  "herramientas/markdown_simple.py")
    og = imagen_og()
    conf, publicados, avisos, errores = cargar(False)
    for a in avisos:
        print("  aviso:", a)
    if errores:
        print("\nNo se generó el cuaderno porque hay errores:", file=sys.stderr)
        for err in errores:
            print("  ✘", err, file=sys.stderr)
        sys.exit(1)
    escribir(conf, publicados, CARPETA, ver, og, False)
    if previa:
        conf, todos, _, errores = cargar(True)
        for err in errores:
            print("  ✘ (vista previa)", err, file=sys.stderr)
        escribir(conf, todos, "cuaderno-vista-previa", ver, og, True)
        print("Vista previa en cuaderno-vista-previa/index.html (no se sube: está en .gitignore).")
    if __name__ == "__main__":
        escribir_sitemap()


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
