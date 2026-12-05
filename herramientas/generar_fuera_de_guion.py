#!/usr/bin/env python3
"""Genera «Fuera de guion» a partir de descubrimientos.js y datos/fuera-de-guion.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_fuera_de_guion.py

Escribe:
  - fuera-de-guion/index.html                 portada de la revista
  - fuera-de-guion/catalogo/index.html        catálogo con búsqueda, filtros y orden
  - fuera-de-guion/obras-maestras/index.html  todas las valoraciones 🎖️
  - fuera-de-guion/resenas/<slug>/index.html  una página por cada reseña con texto
  - fuera-de-guion/datos.js                   datos para el buscador (se arma solo; no editar)
  - fuera-de-guion/rutas.js                   enlaces a las reseñas para la portada del sitio
  - img/fuera-de-guion/og.jpg                 imagen para compartir (si falta y hay Pillow)
  - sitemap.xml

descubrimientos.js no se modifica nunca: los textos salen de ahí.
"""
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (actualizar_versiones_portada, AUTOR, OG_POR_DEFECTO, RAIZ, SITIO, cabecera, cabeza_comun,  # noqa: E402
                   compartir, e, escribir_sitemap, medidas_jpg, pie, version)
from leer_descubrimientos import leer  # noqa: E402

NOMBRE = "Fuera de guion"
CARPETA = "fuera-de-guion"
POR_PAGINA = 24
CATEGORIAS = [("Cine", "cine"), ("Series", "series"), ("Música", "musica"),
              ("Juegos", "juegos"), ("Cómics", "comics"), ("Libros", "libros")]
SLUG_CAT = dict(CATEGORIAS)
VALORES = {5: ("🎖️", "Obra maestra", "Me encanta, la recontrarrecomiendo."),
           4: ("👍", "Está buena", "Funciona y te animo a verla."),
           3: ("😅", "Meh", "Ni fu ni fa, me deja con gusto a poco."),
           2: ("👎", "Mala", "No la recomiendo, no llega a cumplir."),
           1: ("💀", "Pésima", "Huí de esta.")}
MESES = {"enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6, "julio": 7,
         "agosto": 8, "setiembre": 9, "septiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12}
TIPO_SCHEMA = {"Cine": "Movie", "Series": "TVSeries", "Juegos": "VideoGame", "Libros": "Book",
               "Cómics": "Book", "Música": "CreativeWork"}


def slugificar(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def mes_slug(nombre):
    partes = nombre.strip().split()
    num = MESES.get(partes[0].lower())
    if not num or len(partes) != 2:
        raise SystemExit(f"No entiendo el mes «{nombre}» de descubrimientos.js (debe ser «Mes AAAA»).")
    return f"{partes[1]}-{num:02d}"


# ------------------------------------------------------------ datos
def cargar():
    meses = leer(RAIZ / "descubrimientos.js")
    conf = json.loads((RAIZ / "datos/fuera-de-guion.json").read_text(encoding="utf-8"))
    items, usados = [], set()
    for mi, m in enumerate(meses):
        ms = mes_slug(m["mes"])
        for pos, it in enumerate(m["items"]):
            if it["tipo"] not in SLUG_CAT:
                raise SystemExit(f"Categoría desconocida «{it['tipo']}» en {m['mes']}: {it['titulo']}")
            cat = SLUG_CAT[it["tipo"]]
            anio = str(it.get("anio") or "")
            reg = {
                "id": f"{cat}-{it['n']}",
                "cat": cat, "tipo": it["tipo"], "n": it.get("n"),
                "titulo": it["titulo"], "autor": it.get("autor") or "", "anio": anio,
                "anios": sorted({int(a) for a in re.findall(r"\b(1[89]\d\d|20\d\d)\b", anio)}),
                "nota": it.get("nota"),  # None = sin valorar (nunca 0)
                "texto": list(it.get("texto") or []),
                "mes": m["mes"], "mes_slug": ms, "mi": mi, "pos": pos,
            }
            items.append(reg)
    ids = [x["id"] for x in items]
    if len(ids) != len(set(ids)):
        dup = sorted({i for i in ids if ids.count(i) > 1})
        raise SystemExit(f"Hay números repetidos dentro de una misma categoría: {', '.join(dup)}")

    # Dirección de cada reseña: título + año; si se repite, se agrega la categoría y el número.
    for it in items:
        if not it["texto"]:
            it["slug"] = None
            continue
        base = slugificar(it["titulo"]) or it["id"]
        if it["anios"]:
            base += f"-{it['anios'][0]}"
        cand = base
        if cand in usados:
            cand = f"{base}-{it['cat']}"
        if cand in usados:
            cand = f"{base}-{it['id']}"
        usados.add(cand)
        it["slug"] = cand

    por_id = {x["id"]: x for x in items}

    # Portadas autorizadas
    dominios = {d.lower() for d in conf.get("dominios_autorizados", [])}
    for pid, p in conf.get("portadas", {}).items():
        if pid not in por_id:
            raise SystemExit(f"portadas: «{pid}» no existe en descubrimientos.js")
        src = p.get("src", "")
        if src.startswith(("http://", "https://")):
            host = (urlparse(src).hostname or "").lower()
            if not src.startswith("https://") or not any(host == d or host.endswith("." + d) for d in dominios):
                raise SystemExit(f"portadas: la imagen de «{pid}» no está en un sitio autorizado "
                                 f"(agregalo a dominios_autorizados si confiás en él): {src}")
        elif not (RAIZ / src).is_file():
            raise SystemExit(f"portadas: no encuentro el archivo {src} (de «{pid}»)")
        por_id[pid]["portada"] = {"src": src, "alt": p.get("alt") or f"Portada de {por_id[pid]['titulo']}"}

    for fid in conf.get("favoritos", []):
        if fid not in por_id:
            raise SystemExit(f"favoritos: «{fid}» no existe en descubrimientos.js")
    dest = conf.get("destacada") or ""
    if dest and (dest not in por_id or not por_id[dest]["texto"]):
        raise SystemExit(f"destacada: «{dest}» no existe o no tiene reseña escrita")
    if not dest:
        for m in range(len(meses)):
            con = [x for x in items if x["mi"] == m and x["texto"]]
            if con:
                dest = con[-1]["id"]
                break
    return meses, items, por_id, conf, dest


# ------------------------------------------------------------ piezas
def valoracion(it, grande=False):
    v = VALORES.get(it["nota"])
    if not v:
        return '<span class="val sin">Sin valorar</span>'
    clase = "val grande" if grande else "val"
    return f'<span class="{clase}" role="img" aria-label="Valoración: {v[1]}" title="{v[1]}">{v[0]}</span>'


def meta(it):
    return " · ".join(e(x) for x in (it["autor"], it["anio"]) if x)


def src_img(src, base):
    return src if src.startswith("https://") else base + src


def tapa(it, base, decorativa=True, extra=""):
    """Portada: imagen autorizada sobre un marcador tipográfico (que queda si la imagen falla)."""
    pie_tapa = it["anio"] or it["autor"]
    img = ""
    if it.get("portada"):
        alt = "" if decorativa else e(it["portada"]["alt"])
        img = (f'<img src="{e(src_img(it["portada"]["src"], base))}" alt="{alt}" loading="lazy" decoding="async" '
               f'referrerpolicy="no-referrer">')
    oculto = ' aria-hidden="true"' if decorativa or not img else ""
    return (f'<div class="tapa cat-{it["cat"]}{extra}"{oculto}><span class="tapa-cat">{e(it["tipo"])}</span>'
            f'<span class="tapa-tit">{e(it["titulo"])}</span>'
            f'<span class="tapa-pie">{e(pie_tapa)}</span>{img}</div>')


def tarjeta(it, base, h="h3"):
    enlace = f'{base}{CARPETA}/resenas/{it["slug"]}/' if it["slug"] else ""
    tit = f'<a href="{enlace}">{e(it["titulo"])}</a>' if enlace else e(it["titulo"])
    m = meta(it)
    return (f'<li class="obra-fdg{" con-enlace" if enlace else ""}">{tapa(it, base)}'
            f'<div class="obra-info"><p class="obra-kicker">{e(it["tipo"])} <span>#{e(it["n"])}</span></p>'
            f'<{h} class="obra-tit">{tit}</{h}>'
            + (f'<p class="obra-meta">{m}</p>' if m else "")
            + f'<p class="obra-pie">{valoracion(it)}<span class="obra-mes">{e(it["mes"])}</span>'
            + ('<span class="con-resena">Reseña</span>' if enlace else "")
            + "</p></div></li>")


def submenu(base, activo, hay_favoritos):
    items = [("", "Portada"), ("catalogo/", "Catálogo"), ("obras-maestras/", "Obras maestras"),
             ("en-numeros/", "En números"), ("recomendame/", "¿Qué me recomendás hoy?")]
    lis = "".join(
        f'<li><a href="{base}{CARPETA}/{r}"{" aria-current=\"page\"" if r == activo else ""}>{t}</a></li>'
        for r, t in items)
    if hay_favoritos:
        lis += f'<li><a href="{base}{CARPETA}/#favoritos">Favoritos</a></li>'
    return (f'<nav class="fdg-sub" aria-label="{NOMBRE}"><div class="envoltura">'
            f'<a class="fdg-marca" href="{base}{CARPETA}/">{NOMBRE}</a><ul>{lis}</ul></div></nav>')


def cabeza(titulo, desc, url, og, base, ver, tipo="website", extra=""):
    og_src, og_an, og_al, og_alt = og
    og_url = og_src if og_src.startswith("https://") else f"{SITIO}/{og_src}"
    dims = (f'<meta property="og:image:width" content="{og_an}">\n'
            f'<meta property="og:image:height" content="{og_al}">\n') if og_an else ""
    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{tipo}">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{NOMBRE} · {AUTOR}">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{e(og_url)}">
{dims}<meta property="og:image:alt" content="{e(og_alt)}">
<meta name="twitter:card" content="summary_large_image">
{cabeza_comun(base, ["fuera-de-guion.css"], ver)}
{extra}</head>
<body>
{cabecera(base, "descubriendo")}"""


def recortar(texto, maximo=420):
    if len(texto) <= maximo:
        return texto
    corte = texto[:maximo].rsplit(" ", 1)[0].rstrip(",;:.")
    return corte + "…"


# ------------------------------------------------------------ imagen general para compartir
def imagen_og():
    ruta = f"img/{CARPETA}/og.jpg"
    if (RAIZ / ruta).exists():
        return (ruta, *medidas_jpg(ruta), f"{NOMBRE}: lo que Gonzalo Palomeque vio, leyó, escuchó y jugó")
    try:
        from PIL import Image, ImageDraw, ImageFont
        f = RAIZ / "herramientas/fuentes"
        negra = ImageFont.truetype(str(f / "Montserrat-Variable.ttf"), 132)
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
    d.text((72, 92), "INT. BUTACA – MADRUGADA", font=guion, fill=(239, 91, 79))
    d.text((66, 150), "FUERA", font=negra, fill=hueso)
    d.text((66, 290), "DE GUION", font=negra, fill=hueso)
    d.line((72, 470, 560, 470), fill=rojo, width=3)
    d.text((72, 500), "Cine · Series · Música · Juegos · Cómics · Libros", font=guion, fill=hueso)
    d.text((72, 548), "GONZALO PALOMEQUE", font=guion, fill=(162, 157, 150))
    (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
    img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
    print("  creada", ruta)
    return (ruta, W, H, f"{NOMBRE}: lo que Gonzalo Palomeque vio, leyó, escuchó y jugó")


# ------------------------------------------------------------ páginas
def pagina_resena(it, anterior, siguiente, ver, og_general, favoritos):
    base = "../../../"
    url = f"{SITIO}/{CARPETA}/resenas/{it['slug']}/"
    v = VALORES.get(it["nota"])
    titulo = f"{it['titulo']}" + (f" ({it['anio']})" if it["anio"] else "") + f" · Reseña · {NOMBRE}"
    if len(titulo) > 70:   # los buscadores cortan los títulos largos: se resigna el nombre de la sección
        titulo = titulo.rsplit(" · ", 1)[0]
    desc = recortar(" ".join(it["texto"]), 155)
    if it.get("portada"):
        src = it["portada"]["src"]
        dims = medidas_jpg(src) if not src.startswith("https://") and src.lower().endswith((".jpg", ".jpeg")) else (None, None)
        og = (src, *dims, it["portada"]["alt"])
    else:
        og = og_general

    item = {"@type": TIPO_SCHEMA[it["tipo"]], "name": it["titulo"]}
    if it["anios"]:
        item["dateCreated"] = str(it["anios"][0])
    if it["autor"]:
        item["author" if it["tipo"] in ("Libros", "Cómics") else "creator"] = {"@type": "Thing", "name": it["autor"]}
    ld = {"@context": "https://schema.org", "@type": "Review", "url": url, "inLanguage": "es",
          "author": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"},
          "itemReviewed": item, "reviewBody": "\n\n".join(it["texto"]),
          "isPartOf": {"@type": "WebSite", "name": NOMBRE, "url": f"{SITIO}/{CARPETA}/"}}
    if it["nota"] in VALORES:
        ld["reviewRating"] = {"@type": "Rating", "ratingValue": it["nota"], "bestRating": 5, "worstRating": 1}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")

    parrafos = "".join(f"<p>{e(p)}</p>" for p in it["texto"])
    nota_html = (f'<p class="res-val">{valoracion(it, True)}<span><b>{v[1]}</b>{v[2]}</span></p>' if v
                 else '<p class="res-val"><span class="val sin">Sin valorar</span></p>')
    portada_html = tapa(it, base, decorativa=False, extra=" grande")
    m = meta(it)
    favorito = '<p class="res-fav">★ Entre mis favoritos</p>' if it["id"] in favoritos else ""

    def vecino(o, rot):
        if not o:
            return "<span></span>"
        return (f'<a href="../{o["slug"]}/"><small>{rot}</small><b>{e(o["titulo"])}</b>'
                f'<span class="v-meta">{e(o["tipo"])} · {e(o["mes"])}</span></a>')

    cat_url = f'../../catalogo/?categoria={it["cat"]}'
    mes_url = f'../../catalogo/?mes={it["mes_slug"]}'
    return f"""{cabeza(titulo, desc, url, og, base, ver, "article", f'<script type="application/ld+json">{chr(10)}{ld_json}{chr(10)}</script>{chr(10)}')}
{submenu(base, None, bool(favoritos))}
<main id="contenido" tabindex="-1">
<article class="resena">
  <div class="envoltura res-grilla">
    <div class="res-portada">{portada_html}</div>
    <div class="res-cuerpo">
      <p class="res-kicker"><a href="{cat_url}">{e(it['tipo'])}</a> <span>#{e(it['n'])}</span> · Visto en <a href="{mes_url}">{e(it['mes'].lower())}</a></p>
      <h1 class="res-titulo">{e(it['titulo'])}</h1>
      {f'<p class="res-meta">{m}</p>' if m else ''}
      {nota_html}
      {favorito}
      <div class="res-texto">{parrafos}</div>
      <p class="res-firma">Por {AUTOR}</p>
      <div class="acciones">{compartir(url, it['titulo'] + ' · ' + NOMBRE)}</div>
      <p class="res-mas">Más en el catálogo: <a href="{cat_url}&amp;resenas=1">reseñas de {e(it['tipo'].lower())}</a> · <a href="{mes_url}">todo {e(it['mes'].lower())}</a></p>
    </div>
  </div>
</article>
<nav class="envoltura res-vecinas" aria-label="Otras reseñas">
  {vecino(anterior, "Reseña más reciente")}
  {vecino(siguiente, "Reseña anterior")}
</nav>
</main>
{pie(base, ver)}
</body>
</html>
"""


def pagina_portada(meses, items, por_id, conf, dest, ver, og):
    base = "../"
    url = f"{SITIO}/{CARPETA}/"
    favoritos = conf.get("favoritos", [])
    d = por_id[dest]
    total, con = len(items), sum(1 for x in items if x["texto"])
    maestras = [x for x in items if x["nota"] == 5]
    ultimos = [x for x in items if x["mi"] == 0][:10]
    if len(ultimos) < 10:
        ultimos += [x for x in items if x["mi"] == 1][:10 - len(ultimos)]

    v = VALORES.get(d["nota"])
    destacada = f"""<section class="fdg-destacada" aria-labelledby="t-destacada">
  <div class="envoltura dest-grilla">
    <a class="dest-portada" href="resenas/{d['slug']}/" tabindex="-1" aria-hidden="true">{tapa(d, base, extra=" grande")}</a>
    <div>
      <p class="fdg-rot">Reseña destacada · {e(d['tipo'])} · {e(d['mes'])}</p>
      <h2 class="dest-titulo" id="t-destacada"><a href="resenas/{d['slug']}/">{e(d['titulo'])}</a></h2>
      {f'<p class="res-meta">{meta(d)}</p>' if meta(d) else ''}
      {f'<p class="res-val">{valoracion(d, True)}<span><b>{v[1]}</b></span></p>' if v else ''}
      <blockquote class="dest-cita"><p>{e(recortar(d['texto'][0], 520))}</p></blockquote>
      <a class="boton" href="resenas/{d['slug']}/">Leer la reseña completa<span class="sr">: {e(d['titulo'])}</span></a>
    </div>
  </div>
</section>"""

    guia = "".join(f'<li><span class="emo" aria-hidden="true">{v[0]}</span><b>{v[1]}</b>{v[2]}</li>'
                   for k, v in sorted(VALORES.items(), reverse=True))
    guia += '<li><span class="emo sin" aria-hidden="true">—</span><b>Sin valorar</b>Todavía no le puse nota.</li>'

    fav_html = ""
    if favoritos:
        tarjetas = "".join(tarjeta(por_id[f], base) for f in favoritos)
        fav_html = f"""<section class="fdg-bloque" id="favoritos" aria-labelledby="t-favoritos">
  <div class="envoltura"><h2 class="fdg-h" id="t-favoritos">Mis favoritos</h2>
  <ul class="obras grilla">{tarjetas}</ul></div>
</section>"""

    cats = "".join(
        f'<li><a href="catalogo/?categoria={s}"><b>{e(n)}</b><span>{sum(1 for x in items if x["cat"] == s)}</span></a></li>'
        for n, s in CATEGORIAS if any(x["cat"] == s for x in items))
    archivo = "".join(
        f'<li><a href="catalogo/?mes={mes_slug(m["mes"])}"><b>{e(m["mes"])}</b><span>{len(m["items"])}</span></a></li>'
        for m in meses)
    opciones_cat = "".join(f'<option value="{s}">{e(n)}</option>' for n, s in CATEGORIAS)

    return f"""{cabeza(f"{NOMBRE} · Cine, series, música, juegos y lecturas",
                 f"Lo que vi, leí y escuché cada mes, con mi valoración. {total} registros y {con} reseñas de {AUTOR}.",
                 url, og, base, ver, extra=f'<script src="datos.js?v={ver}" defer></script>{chr(10)}<script src="{base}js/fuera-de-guion.js?v={ver}" defer></script>{chr(10)}')}
{submenu(base, "", bool(favoritos))}
<main id="contenido" tabindex="-1">
<header class="fdg-cabecera">
  <div class="envoltura">
    <p class="fdg-rot">INT. BUTACA – MADRUGADA</p>
    <h1 class="fdg-nombre">{NOMBRE}</h1>
    <p class="fdg-bajada">Lo que vi, leí y escuché cada mes, con mi valoración.</p>
    <p class="fdg-edicion">Edición {e(meses[0]['mes'].lower())} · {total} registros · {con} reseñas · {len(maestras)} obras maestras</p>
  </div>
</header>

{destacada}

<section class="fdg-bloque" aria-labelledby="t-ultimos">
  <div class="envoltura">
    <div class="fdg-h-fila"><h2 class="fdg-h" id="t-ultimos">Últimos descubrimientos</h2><a class="fdg-ver" href="catalogo/">Ver el catálogo completo →</a></div>
    <ul class="obras grilla">{"".join(tarjeta(x, base) for x in ultimos)}</ul>
  </div>
</section>

<section class="fdg-bloque carbon" aria-labelledby="t-maestras">
  <div class="envoltura">
    <div class="fdg-h-fila"><h2 class="fdg-h" id="t-maestras"><span aria-hidden="true">🎖️</span> Obras maestras</h2><a class="fdg-ver" href="obras-maestras/">Ver las {len(maestras)} →</a></div>
    <ul class="obras grilla tira">{"".join(tarjeta(x, base) for x in maestras[:6])}</ul>
  </div>
</section>

{fav_html}

<section class="fdg-bloque" id="al-azar" aria-labelledby="t-azar">
  <div class="envoltura azar-grilla">
    <div>
      <h2 class="fdg-h" id="t-azar">¿No sabés qué ver?</h2>
      <p class="fdg-txt">Una recomendación al azar entre lo que valoré 🎖️ o 👍.</p>
      <form class="solo-js azar-form" id="azar-form">
        <label for="azar-cat">Categoría</label>
        <select id="azar-cat"><option value="">Cualquiera</option>{opciones_cat}</select>
        <label class="check"><input type="checkbox" id="azar-resena"> Solo con reseña</label>
        <button class="boton" type="submit">Recomendame algo</button>
      </form>
      <p class="fdg-txt"><a href="recomendame/">Más filtros en «¿Qué me recomendás hoy?»</a> · <a href="en-numeros/">Fuera de guion en números</a></p>
      <noscript><p class="fdg-txt">Para la recomendación al azar hace falta JavaScript. Podés recorrer las <a href="obras-maestras/">obras maestras</a>.</p></noscript>
    </div>
    <div class="azar-resultado" id="azar-resultado" aria-live="polite"></div>
  </div>
</section>

<section class="fdg-bloque carbon" aria-labelledby="t-guia">
  <div class="envoltura indice-grilla">
    <div><h2 class="fdg-h" id="t-guia">Cómo valoro</h2><ul class="guia-fdg">{guia}</ul></div>
    <div><h2 class="fdg-h">Por categoría</h2><ul class="indice">{cats}</ul></div>
    <div><h2 class="fdg-h">Archivo por mes</h2><ul class="indice">{archivo}</ul></div>
  </div>
</section>
</main>
{pie(base, ver)}
</body>
</html>
"""


def pagina_catalogo(meses, items, conf, ver, og):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/catalogo/"
    anios = sorted({a for x in items for a in x["anios"]}, reverse=True)
    opc = lambda pares: "".join(f'<option value="{v}">{e(t)}</option>' for v, t in pares)  # noqa: E731
    vals = [(str(k), f"{VALORES[k][0]} {VALORES[k][1]}") for k in (5, 4, 3, 2, 1)] + [("sin", "Sin valorar")]
    iniciales = "".join(tarjeta(x, base) for x in items[:POR_PAGINA])
    return f"""{cabeza(f"Catálogo · {NOMBRE} · {AUTOR}",
                 f"Buscá entre {len(items)} películas, series, discos, juegos, cómics y libros, con valoraciones y reseñas.",
                 url, og, base, ver, extra=f'<script src="../datos.js?v={ver}" defer></script>{chr(10)}<script src="{base}js/fuera-de-guion.js?v={ver}" defer></script>{chr(10)}')}
{submenu(base, "catalogo/", bool(conf.get("favoritos")))}
<main id="contenido" tabindex="-1">
<header class="fdg-cabecera chica">
  <div class="envoltura">
    <p class="fdg-rot">{NOMBRE}</p>
    <h1 class="fdg-nombre">Catálogo</h1>
    <p class="fdg-bajada">Todo lo que vi, leí, escuché y jugué. Buscá por título, autor, año o por lo que dice la reseña.</p>
  </div>
</header>
<section class="catalogo envoltura" aria-label="Catálogo">
  <form class="controles" id="controles" role="search" data-por-pagina="{POR_PAGINA}">
    <div class="campo buscar">
      <label for="f-q">Buscar</label>
      <input id="f-q" name="q" type="search" autocomplete="off" placeholder="Título, autor, año, reseña…">
    </div>
    <div class="campo"><label for="f-categoria">Categoría</label>
      <select id="f-categoria" name="categoria"><option value="">Todas</option>{opc([(s, n) for n, s in CATEGORIAS])}</select></div>
    <div class="campo"><label for="f-valoracion">Valoración</label>
      <select id="f-valoracion" name="valoracion"><option value="">Todas</option>{opc(vals)}</select></div>
    <div class="campo"><label for="f-anio">Año de la obra</label>
      <select id="f-anio" name="anio"><option value="">Todos</option>{opc([(str(a), str(a)) for a in anios])}</select></div>
    <div class="campo"><label for="f-mes">Mes</label>
      <select id="f-mes" name="mes"><option value="">Todos</option>{opc([(mes_slug(m["mes"]), m["mes"]) for m in meses])}</select></div>
    <div class="campo orden"><label for="f-orden">Ordenar por</label>
      <select id="f-orden" name="orden">{opc([("recientes", "Fecha: más recientes"), ("antiguos", "Fecha: más antiguos"), ("titulo", "Título (A–Z)"), ("valoracion", "Valoración")])}</select></div>
    <label class="check campo-check"><input id="f-resenas" name="resenas" type="checkbox" value="1"> Solo con reseña</label>
  </form>
  <div class="barra-res">
    <p class="cuenta-res" id="cuenta" role="status" aria-live="polite">Mostrando {min(POR_PAGINA, len(items))} de {len(items)}</p>
    <div class="vista" role="group" aria-label="Vista">
      <button type="button" data-vista="grilla" aria-pressed="true">Grilla</button>
      <button type="button" data-vista="lista" aria-pressed="false">Lista</button>
    </div>
    <button class="boton linea chico" type="button" id="limpiar" hidden>Limpiar filtros</button>
    <button class="boton linea chico" type="button" id="copiar-busqueda" hidden>Copiar enlace a esta búsqueda</button>
    <span class="estado" id="estado-busqueda" role="status" aria-live="polite"></span>
  </div>
  <h2 class="sr">Resultados</h2>
  <ul class="obras grilla" id="resultados">{iniciales}</ul>
  <p class="sin-res" id="sin-res" hidden>No encontré nada con esos filtros. Probá con menos.</p>
  <p class="mas"><button class="boton" type="button" id="mostrar-mas" hidden>Mostrar más</button></p>
  <noscript><p class="fdg-txt">Sin JavaScript se ven los {POR_PAGINA} registros más recientes. Las reseñas completas están en la <a href="../obras-maestras/">sección de obras maestras</a> y en cada página de reseña.</p></noscript>
</section>
</main>
{pie(base, ver)}
</body>
</html>
"""


def pagina_maestras(items, conf, ver, og):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/obras-maestras/"
    maestras = [x for x in items if x["nota"] == 5]
    grupos = ""
    for n, s in CATEGORIAS:
        g = [x for x in maestras if x["cat"] == s]
        if g:
            grupos += (f'<section class="fdg-bloque" aria-labelledby="t-{s}"><div class="envoltura">'
                       f'<div class="fdg-h-fila"><h2 class="fdg-h" id="t-{s}">{e(n)} <span class="cuenta-h">{len(g)}</span></h2>'
                       f'<a class="fdg-ver" href="../catalogo/?categoria={s}&amp;valoracion=5">Ver en el catálogo →</a></div>'
                       f'<ul class="obras grilla">{"".join(tarjeta(x, base) for x in g)}</ul></div></section>')
    return f"""{cabeza(f"Obras maestras · {NOMBRE} · {AUTOR}",
                 f"Las {len(maestras)} obras que valoré 🎖️: me encantan y las recontrarrecomiendo.",
                 url, og, base, ver)}
{submenu(base, "obras-maestras/", bool(conf.get("favoritos")))}
<main id="contenido" tabindex="-1">
<header class="fdg-cabecera chica">
  <div class="envoltura">
    <p class="fdg-rot">{NOMBRE} · 🎖️</p>
    <h1 class="fdg-nombre">Obras maestras</h1>
    <p class="fdg-bajada">Me encanta, la recontrarrecomiendo. {len(maestras)} obras con la valoración más alta.</p>
  </div>
</header>
{grupos}
</main>
{pie(base, ver)}
</body>
</html>
"""


# ------------------------------------------------------------ en números, recomendador y resumen anual
# Estas páginas calculan todo en el navegador a partir de descubrimientos.js (js/estadisticas.js):
# cuando se agrega un registro, se actualizan solas. Acá solo se arma el esqueleto.
def scripts_datos(base, ver):
    return (f'<script src="{base}descubrimientos.js?v={version("descubrimientos.js")}" defer></script>\n'
            f'<script src="{base}{CARPETA}/rutas.js?v={version(CARPETA + "/rutas.js")}" defer></script>\n'
            f'<script src="{base}js/estadisticas.js?v={ver}" defer></script>')


def pagina_numeros(meses, conf, ver, og):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/en-numeros/"
    return f"""{cabeza(f"En números · {NOMBRE} · {AUTOR}",
                 "Estadísticas de lo que vi, leí, escuché y jugué: categorías, valoraciones, meses, autores y obras maestras.",
                 url, og, base, ver).replace('fuera-de-guion.css?v=' + ver + '">', 'fuera-de-guion.css?v=' + ver + '">' + chr(10) + f'<link rel="stylesheet" href="{base}css/estadisticas.css?v={ver}">')}
{submenu(base, "en-numeros/", bool(conf.get("favoritos")))}
<main id="contenido" tabindex="-1">
<header class="fdg-cabecera chica">
  <div class="envoltura">
    <p class="fdg-rot">{NOMBRE}</p>
    <h1 class="fdg-nombre">En números</h1>
    <p class="fdg-bajada">Todo lo registrado en el cuaderno, contado. Un <b>registro</b> es cada entrada (una revisión cuenta como registro); una <b>obra única</b> junta los registros de la misma obra.</p>
    <p class="est-actualizado" id="actualizado"></p>
  </div>
</header>
<div class="envoltura est-grilla" id="panel" aria-live="off">
  <noscript><p class="fdg-txt">Las estadísticas se calculan en el navegador y necesitan JavaScript. Podés recorrer el <a href="../catalogo/">catálogo</a>.</p></noscript>
</div>
</main>
{scripts_datos(base, ver)}
{pie(base, ver)}
</body>
</html>
"""


def pagina_recomendador(conf, ver, og):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/recomendame/"
    vals = "".join(f'<option value="{k}">Solo {VALORES[k][0]} {VALORES[k][1]}</option>' for k in (5, 4))
    return f"""{cabeza(f"¿Qué me recomendás hoy? · {NOMBRE} · {AUTOR}",
                 "Una recomendación al azar entre las obras que valoré 🎖️ o 👍, con filtros por categoría, año y reseña.",
                 url, og, base, ver).replace('fuera-de-guion.css?v=' + ver + '">', 'fuera-de-guion.css?v=' + ver + '">' + chr(10) + f'<link rel="stylesheet" href="{base}css/estadisticas.css?v={ver}">')}
{submenu(base, "recomendame/", bool(conf.get("favoritos")))}
<main id="contenido" tabindex="-1">
<header class="fdg-cabecera chica">
  <div class="envoltura">
    <p class="fdg-rot">{NOMBRE}</p>
    <h1 class="fdg-nombre">¿Qué me recomendás hoy?</h1>
    <p class="fdg-bajada">Elijo al azar entre lo que valoré 🎖️ o 👍. Si hay otras opciones, no repito la última.</p>
  </div>
</header>
<div class="envoltura reco">
  <form class="solo-js reco-form" id="recomendador">
    <div class="campo"><label for="r-categoria">Categoría</label><select id="r-categoria" name="categoria"><option value="">Todas</option></select></div>
    <div class="campo"><label for="r-anio">Año de estreno</label><select id="r-anio" name="anio"><option value="">Cualquiera</option></select></div>
    <div class="campo"><label for="r-valoracion">Valoración</label><select id="r-valoracion" name="valoracion"><option value="">🎖️ o 👍</option>{vals}</select></div>
    <div class="campo"><label for="r-resena">Reseña</label><select id="r-resena" name="resena"><option value="">Con o sin reseña</option><option value="con">Solo con reseña</option><option value="sin">Solo sin reseña</option></select></div>
    <p class="reco-opciones" id="opciones" role="status" aria-live="polite"></p>
    <div class="botones"><button class="boton" type="submit">Recomendame algo</button><button class="boton linea chico" type="reset">Limpiar filtros</button></div>
  </form>
  <noscript><p class="fdg-txt">La recomendación al azar necesita JavaScript. Mientras tanto, podés ver las <a href="../obras-maestras/">obras maestras</a>.</p></noscript>
  <div class="reco-salida" id="recomendacion" aria-live="polite"></div>
</div>
</main>
{scripts_datos(base, ver)}
{pie(base, ver)}
</body>
</html>
"""


def imagen_resumen(anio):
    """img/fuera-de-guion/resumen-<año>.jpg para compartir (solo el título: los números se actualizan)."""
    ruta = f"img/{CARPETA}/resumen-{anio}.jpg"
    if (RAIZ / ruta).exists():
        return ruta
    try:
        from PIL import Image, ImageDraw, ImageFont
        f = RAIZ / "herramientas/fuentes"
        grande = ImageFont.truetype(str(f / "Montserrat-Variable.ttf"), 300)
        grande.set_variation_by_name("Black")
        medio = ImageFont.truetype(str(f / "Montserrat-Variable.ttf"), 64)
        medio.set_variation_by_name("Black")
        guion = ImageFont.truetype(str(f / "CourierPrime-Bold.ttf"), 28)
    except (ImportError, OSError):
        return None
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), (0, 0, 0))
    d = ImageDraw.Draw(img)
    rojo, hueso = (215, 40, 31), (241, 238, 232)
    d.rectangle((0, 0, W, 14), fill=rojo)
    d.text((72, 84), f"{NOMBRE.upper()} · RESUMEN ANUAL", font=guion, fill=(239, 91, 79))
    d.text((52, 110), str(anio), font=grande, fill=rojo)
    d.text((72, 440), "LO QUE VI, LEÍ,", font=medio, fill=hueso)
    d.text((72, 510), "ESCUCHÉ Y JUGUÉ", font=medio, fill=hueso)
    d.text((W - 72 - d.textlength("GONZALO PALOMEQUE", font=guion), 560), "GONZALO PALOMEQUE", font=guion, fill=(162, 157, 150))
    (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
    img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
    print("  creada", ruta)
    return ruta


def pagina_resumen(anio, conf, ver, og_general):
    base = "../../../"
    url = f"{SITIO}/{CARPETA}/resumen/{anio}/"
    img = imagen_resumen(anio)
    og = (img, 1200, 630, f"Resumen {anio} de {NOMBRE}") if img else og_general
    return f"""{cabeza(f"{anio} en {NOMBRE} · Resumen anual · {AUTOR}",
                 f"El año {anio} en {NOMBRE}: lo que vi, leí, escuché y jugué, las obras maestras y los números del año.",
                 url, og, base, ver, "article").replace('fuera-de-guion.css?v=' + ver + '">', 'fuera-de-guion.css?v=' + ver + '">' + chr(10) + f'<link rel="stylesheet" href="{base}css/estadisticas.css?v={ver}">')}
{submenu(base, None, bool(conf.get("favoritos")))}
<main id="contenido" tabindex="-1">
<article>
<header class="ra-cabecera">
  <div class="envoltura">
    <p class="fdg-rot">{NOMBRE} · Resumen anual</p>
    <h1><span class="ra-anio">{anio}</span><span class="ra-titulo">Lo que vi, leí, escuché y jugué</span></h1>
  </div>
</header>
<div class="envoltura">
  <div class="ra-cuerpo">
    <div id="resumen-anual" data-anio="{anio}">
      <noscript><p class="fdg-txt">El resumen se calcula con los datos del cuaderno y necesita JavaScript. Podés ver el <a href="../../catalogo/?q={anio}">catálogo</a>.</p></noscript>
    </div>
    <div class="ra-compartir">
      <p>Por {AUTOR}. Los números se actualizan solos con cada registro nuevo.</p>
      <div class="acciones">{compartir(url, f"{anio} en {NOMBRE}")}<a class="boton linea chico" href="../../en-numeros/">Todas las estadísticas</a></div>
    </div>
  </div>
</div>
</article>
</main>
{scripts_datos(base, ver)}
{pie(base, ver)}
</body>
</html>
"""


def datos_js(items, meses, ver):
    salida = {
        "version": ver,
        "categorias": [{"slug": s, "nombre": n} for n, s in CATEGORIAS],
        "meses": [{"slug": mes_slug(m["mes"]), "nombre": m["mes"]} for m in meses],
        "valores": {str(k): [v[0], v[1]] for k, v in VALORES.items()},
        "items": [{
            "id": x["id"], "cat": x["cat"], "tipo": x["tipo"], "n": x["n"], "titulo": x["titulo"],
            "autor": x["autor"], "anio": x["anio"], "anios": x["anios"], "nota": x["nota"],
            "mes": x["mes_slug"], "mesNombre": x["mes"], "mi": x["mi"], "pos": x["pos"],
            "slug": x["slug"], "texto": "\n".join(x["texto"]),
            "portada": x.get("portada"),
        } for x in items],
    }
    return ("// Generado por herramientas/generar_fuera_de_guion.py a partir de descubrimientos.js. No editar.\n"
            "window.FDG = " + json.dumps(salida, ensure_ascii=False, separators=(",", ":")) + ";\n")


def main():
    meses, items, por_id, conf, dest = cargar()
    favoritos = conf.get("favoritos", [])
    ver = version("descubrimientos.js", "datos/fuera-de-guion.json", "css/variables.css", "css/base.css",
                  "css/componentes.css", "css/fuera-de-guion.css", "css/estadisticas.css", "js/comun.js",
                  "js/fuera-de-guion.js", "js/estadisticas.js")
    og = imagen_og()
    raiz = RAIZ / CARPETA
    # Las reseñas se regeneran completas: se borran las viejas para no dejar páginas huérfanas.
    if (raiz / "resenas").exists():
        shutil.rmtree(raiz / "resenas")
    resenas = [x for x in items if x["slug"]]
    for k, it in enumerate(resenas):
        anterior = resenas[k - 1] if k > 0 else None
        siguiente = resenas[k + 1] if k + 1 < len(resenas) else None
        destino = raiz / "resenas" / it["slug"] / "index.html"
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(pagina_resena(it, anterior, siguiente, ver, og, favoritos), encoding="utf-8")
    print(f"escritas {len(resenas)} reseñas en {CARPETA}/resenas/")
    (raiz / "datos.js").write_text(datos_js(items, meses, ver), encoding="utf-8")
    rutas = {x["id"]: x["slug"] for x in resenas}
    (raiz / "rutas.js").write_text(
        "// Generado por herramientas/generar_fuera_de_guion.py. No editar.\n"
        "window.FDG_RUTAS = " + json.dumps(rutas, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    print(f"escritos {CARPETA}/datos.js y {CARPETA}/rutas.js ({len(items)} registros)")
    for ruta, html in (("index.html", pagina_portada(meses, items, por_id, conf, dest, ver, og)),
                       ("catalogo/index.html", pagina_catalogo(meses, items, conf, ver, og)),
                       ("obras-maestras/index.html", pagina_maestras(items, conf, ver, og)),
                       ("en-numeros/index.html", pagina_numeros(meses, conf, ver, og)),
                       ("recomendame/index.html", pagina_recomendador(conf, ver, og))):
        destino = raiz / ruta
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(html, encoding="utf-8")
        print("escrito", f"{CARPETA}/{ruta}")
    for anio in sorted({m["mes"].split()[-1] for m in meses}):
        destino = raiz / "resumen" / anio / "index.html"
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(pagina_resumen(anio, conf, ver, og), encoding="utf-8")
        print(f"escrito {CARPETA}/resumen/{anio}/index.html")
    (raiz / "resumen" / "index.html").write_text(
        f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Resumen anual · {NOMBRE}</title>
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url={max(m["mes"].split()[-1] for m in meses)}/">
</head><body><p><a href="{max(m["mes"].split()[-1] for m in meses)}/">Ir al último resumen anual</a></p></body></html>
''', encoding="utf-8")
    escribir_sitemap()
    actualizar_versiones_portada()


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
