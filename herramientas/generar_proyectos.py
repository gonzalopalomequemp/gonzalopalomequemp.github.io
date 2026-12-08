#!/usr/bin/env python3
"""Genera las páginas de proyectos en desarrollo a partir de datos/proyectos.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_proyectos.py

Escribe:
  - proyectos/<slug>/index.html   una página por proyecto
  - proyectos/index.html          redirige a la sección «En desarrollo» de la portada
  - img/proyectos/og/<slug>.jpg   imagen para compartir en redes (solo si falta y hay Pillow)
  - img/proyectos/concepto/       versiones web (WebP + JPG, 400/800/1280/ancho original) del arte conceptual
                                  de «portada»; el PNG original de img/proyectos/concepto/originales/ no se toca
  - index.html                    solo el bloque entre <!-- PROYECTOS:INICIO --> y <!-- PROYECTOS:FIN -->
  - sitemap.xml

Las páginas no necesitan nada para funcionar. Pillow (pip install pillow) solo hace falta
para crear la imagen para compartir de un proyecto nuevo.
"""
import json
import re
import sys
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import imagenes  # noqa: E402
from comun import (actualizar_versiones_portada, AUTOR, OG_POR_DEFECTO, RAIZ, SITIO, cabecera, cabeza_comun,  # noqa: E402
                   compartir, descargas, e, escribir_sitemap, fecha_larga, galeria,
                   medidas_jpg, pie, version, visor)

FILTROS = [("largometraje", "Largometraje"), ("cortometraje", "Cortometraje"), ("serie", "Serie"),
           ("novela", "Novela"), ("comic", "Cómic"), ("otros", "Otros formatos")]


def inicial(titulo):
    return titulo.strip()[0].upper()


# ------------------------------------------------------------ imagen para compartir
def imagen_og(slug, p):
    """Crea img/proyectos/og/<slug>.jpg (1200 x 630) si no existe. Devuelve la ruta o None."""
    ruta = f"img/proyectos/og/{slug}.jpg"
    if (RAIZ / ruta).exists():
        return ruta
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        print(f"  (sin Pillow: {slug} usa la imagen general para compartir)")
        return None
    fuentes = RAIZ / "herramientas/fuentes"
    try:
        negra = ImageFont.truetype(str(fuentes / "Montserrat-Variable.ttf"), 120)
        negra.set_variation_by_name("Black")
        semi = ImageFont.truetype(str(fuentes / "Montserrat-Variable.ttf"), 30)
        semi.set_variation_by_name("SemiBold")
        guion = ImageFont.truetype(str(fuentes / "CourierPrime-Bold.ttf"), 26)
    except OSError:
        print(f"  (faltan las fuentes en herramientas/fuentes: {slug} usa la imagen general)")
        return None

    W, H, M = 1200, 630, 48
    hueso, rojo, negro = (241, 238, 232), (215, 40, 31), (0, 0, 0)
    fondo = rojo if p.get("estilo") == "roja" else negro
    img = Image.new("RGB", (W, H), fondo)
    d = ImageDraw.Draw(img)
    if p.get("estilo") == "trama":
        for y in range(0, H, 10):
            for x in range(0, W, 10):
                d.ellipse((x, y, x + 2.4, y + 2.4), fill=rojo)
    borde = hueso if fondo == negro else hueso
    d.rectangle((M, M, W - M, H - M), outline=borde, width=4)
    texto_chico = hueso
    d.text((M + 40, M + 38), f"EN DESARROLLO · {p['formato_texto'].upper()}", font=guion,
           fill=texto_chico if fondo == rojo else (239, 91, 79))

    # Título: achica hasta que entre en 2 líneas.
    titulo = p["titulo"].upper()
    ancho_max = W - 2 * (M + 40)
    tam, max_lineas = 150, 1
    while tam > 60:
        if tam < 104 and max_lineas == 1:
            tam, max_lineas = 150, 2  # no entra en una línea grande: probar en dos
        negra = ImageFont.truetype(str(fuentes / "Montserrat-Variable.ttf"), tam)
        negra.set_variation_by_name("Black")
        palabras, lineas, actual = titulo.split(), [], ""
        for w in palabras:
            prueba = (actual + " " + w).strip()
            if d.textlength(prueba, font=negra) <= ancho_max:
                actual = prueba
            else:
                lineas.append(actual)
                actual = w
        lineas.append(actual)
        if len(lineas) <= max_lineas and all(d.textlength(li, font=negra) <= ancho_max for li in lineas):
            break
        tam -= 6
    y = M + 100
    for li in lineas:
        if p.get("estilo") == "trama":
            caja = d.textbbox((M + 40, y), li, font=negra)
            d.rectangle((caja[0] - 8, caja[1] - 6, caja[2] + 8, caja[3] + 8), fill=negro)
        d.text((M + 40, y), li, font=negra, fill=hueso)
        y += int(tam * 0.92)
    if p.get("genero"):
        if p.get("estilo") == "trama":
            caja = d.textbbox((M + 40, y + 30), p["genero"], font=semi)
            d.rectangle((caja[0] - 8, caja[1] - 6, caja[2] + 8, caja[3] + 8), fill=negro)
        d.text((M + 40, y + 30), p["genero"], font=semi, fill=hueso)
    firma = "GONZALO PALOMEQUE"
    if p.get("estilo") == "trama":
        caja = d.textbbox((M + 40, H - M - 64), firma, font=guion)
        d.rectangle((caja[0] - 8, caja[1] - 6, caja[2] + 8, caja[3] + 8), fill=negro)
    d.text((M + 40, H - M - 64), firma, font=guion, fill=hueso)
    (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
    img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
    print("  creada", ruta)
    return ruta


# ------------------------------------------------------------ arte conceptual (fase 2E)
CARPETA_CONCEPTO = "img/proyectos/concepto"
ANCHOS_CONCEPTO = (400, 800, 1280, 1920)  # 400: miniatura de «anterior / siguiente»; nunca se amplía el original
TAM_TARJETA = "(min-width: 880px) min(46vw, 560px), calc(100vw - 40px)"  # hasta 560 px: 800 y 1280 alcanzan (también en 2x)
TAM_FICHA = "(min-width: 1200px) 660px, (min-width: 1024px) 56vw, calc(100vw - 40px)"
TAM_MINI = "96px"


def concepto(p):
    """[(ancho, alto, ruta_sin_ext)] del arte conceptual del proyecto, o [] si no tiene imagen."""
    if not p.get("portada"):
        return []
    return imagenes.versiones(p["portada"]["src"], CARPETA_CONCEPTO, ANCHOS_CONCEPTO)


def imagen_proyecto(p, sizes, base="", carga="lazy", minima=0, maxima=10**6, alt=None):
    vers = [v for v in concepto(p) if minima <= v[0] <= maxima] or concepto(p)
    w, h = imagenes.medidas(p["portada"]["src"])
    return imagenes.picture(vers, p["portada"]["alt"] if alt is None else alt, w, h, sizes, base, carga)


def mayor(p, ext="webp"):
    return f'{concepto(p)[-1][2]}.{ext}'


def datos_linea(p):
    """«Largometraje · Drama romántico de época»"""
    return " · ".join(x for x in (p["formato_texto"], p.get("genero")) if x)


def estado_html(p):
    if not p.get("estado"):
        return ""
    return f'<p class="sv-estado"><span class="sr">Estado: </span>{e(p["estado"])}</p>'


def historias(fuente):
    """Proyectos de la grilla (todos menos el universo compartido), en el orden editorial."""
    universo = fuente.get("universo_compartido")
    return [s for s in fuente["orden"] if s != universo]


# ------------------------------------------------------------ página de proyecto (DESIGN-006)
def pagina(slug, p, anterior, siguiente, todos, fuente, ver):
    base = "../../"
    general, contacto = fuente["colaboracion_general"], fuente["contacto"]
    url = f"{SITIO}/proyectos/{slug}/"
    titulo_doc = f"{p['titulo']} · {p['formato_texto']} en desarrollo · {AUTOR}"
    desc = p["logline"] if len(p["logline"]) <= 160 else p["logline"][:157].rsplit(" ", 1)[0] + "…"

    og = imagen_og(slug, p)
    if og:
        og_src, (og_an, og_al) = og, medidas_jpg(og)
        og_alt = f"{p['titulo']}: {p['formato_texto'].lower()} en desarrollo de {AUTOR}"
    elif p.get("portada"):
        og_src = mayor(p, "jpg")
        og_an, og_al = imagenes.medidas(og_src)
        og_alt = p["portada"]["alt"]
    else:
        og_src, og_an, og_al, og_alt = (OG_POR_DEFECTO[k] for k in ("src", "ancho", "alto", "alt"))

    ld = {
        "@context": "https://schema.org",
        "@type": "CreativeWork",
        "name": p["titulo"],
        "url": url,
        "description": p["logline"],
        "inLanguage": "es",
        "author": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"},
        "creativeWorkStatus": p.get("estado") or "En desarrollo",
    }
    if p.get("genero"):
        ld["genre"] = p["genero"]
    if p.get("actualizado"):
        ld["dateModified"] = p["actualizado"]
    if p.get("portada"):
        ld["image"] = f"{SITIO}/{[r for w, _, r in concepto(p) if w >= 1280][0]}.jpg"
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")

    universo = fuente.get("universo_compartido")
    lista = historias(fuente)
    if slug in lista:
        ubicacion = (f'Proyectos en desarrollo · <span aria-label="Proyecto {lista.index(slug) + 1} de {len(lista)}">'
                     f'{lista.index(slug) + 1:02d} / {len(lista):02d}</span>')
    else:
        ubicacion = f"Proyectos en desarrollo · {e(p['formato_texto'])}"

    # B. Presentación visual: arte conceptual protagonista (ampliable en el visor) + título y datos
    imagen = ""
    if p.get("portada"):
        pic = imagen_proyecto(p, TAM_FICHA, base, carga="eager", minima=800)
        tipo = e(p["portada"].get("tipo") or "Imagen del proyecto")
        imagen = (f'<figure class="proy-hero-imagen"><ul class="galeria galeria-concepto"><li>'
                  f'<button type="button" data-grande="{base}{e(mayor(p))}" data-alt="{e(p["portada"]["alt"])}" '
                  f'aria-label="Ampliar: {tipo.lower()} de {e(p["titulo"])}">{pic}</button></li></ul>'
                  f'<figcaption class="proy-tipo">{tipo}</figcaption></figure>')
    metas = []
    if p.get("estado"):
        metas.append(estado_html(p))
    if p.get("actualizado"):
        metas.append(f'<p class="sv-t-meta">Actualizado el <time datetime="{e(p["actualizado"])}">'
                     f'{fecha_larga(p["actualizado"])}</time></p>')

    # C. Información narrativa (solo lo que existe)
    narrativa = [f'<div class="proy-logline"><h2 class="proy-rotulo" id="t-logline">Logline</h2><p>{e(p["logline"])}</p></div>']
    if p.get("premisa"):
        narrativa.append(f'<h3 class="ficha-sub">Premisa</h3><p class="proy-texto">{e(p["premisa"])}</p>')
    if p.get("sinopsis"):
        narrativa.append('<h3 class="ficha-sub">Sinopsis</h3><div class="proy-texto">'
                         + "".join(f"<p>{e(x)}</p>" for x in p["sinopsis"]) + "</div>")
    if p.get("vision_autor"):
        vis = p["vision_autor"] if isinstance(p["vision_autor"], list) else [p["vision_autor"]]
        narrativa.append('<h3 class="ficha-sub">Visión del autor</h3><div class="proy-texto">'
                         + "".join(f"<p>{e(x)}</p>" for x in vis) + "</div>")

    bloques = []
    # D. Universo visual: galería conceptual adicional, referencias y relacionados (si hay)
    if p.get("galeria"):
        bloques.append(("carbon", "Galería conceptual", "galeria", galeria(p["galeria"], base, "Imagen conceptual")))
    if p.get("referencias"):
        items = "".join(
            f'<li><b>{e(r["titulo"])}</b>'
            + (f'<span class="autor">{e(r["autor"])}</span>' if r.get("autor") else "")
            + (f'<p>{e(r["nota"])}</p>' if r.get("nota") else "") + "</li>"
            for r in p["referencias"])
        bloques.append(("", "Referencias artísticas", "referencias", f'<ul class="referencias">{items}</ul>'))
    if p.get("relacionados"):
        items = "".join(
            f'<li><a href="../{r}/"><small>{e(todos[r]["formato_texto"])}</small><b>{e(todos[r]["titulo"])}</b></a></li>'
            for r in p["relacionados"] if r in todos)
        bloques.append(("", "Proyectos relacionados", "relacionados", f'<ul class="relacionados">{items}</ul>'))
    # E. Información de producción (solo datos registrados)
    produccion = []
    if p.get("estado"):
        produccion.append(f"<dt>Estado</dt><dd>{e(p['estado'])}</dd>")
    if p.get("actualizado"):
        produccion.append(f"<dt>Actualizado</dt><dd>{fecha_larga(p['actualizado'])}</dd>")
    if produccion or p.get("descargables"):
        cuerpo = f'<dl class="ficha-tecnica">{"".join(produccion)}</dl>' if produccion else ""
        if p.get("descargables"):
            cuerpo += '<h3 class="ficha-sub">Materiales disponibles</h3>' + descargas(p["descargables"], base)
        bloques.append(("carbon", "Producción", "produccion", cuerpo))

    html_bloques = "\n".join(
        f'<section class="bloque {cl}" aria-labelledby="t-{ide}"><div class="envoltura">'
        f'<h2 class="bloque-t" id="t-{ide}">{e(t)}</h2>{cuerpo}</div></section>'
        for cl, t, ide, cuerpo in bloques)

    # F. Contacto contextual (mailto existente, con asunto del proyecto)
    asunto = f"{p['titulo']}: propuesta de desarrollo, producción o colaboración"
    cuerpo_mail = (f"Hola, Gonzalo:\n\nMe interesa el proyecto «{p['titulo']}» ({p['formato_texto'].lower()}).\n\n"
                   "Quién soy y qué propongo:\n\n")
    mailto = f"mailto:{contacto}?subject={quote(asunto)}&body={quote(cuerpo_mail)}"
    disponibilidad = p.get("colaboracion") or general

    def enlace_entre(s, rotulo):
        o = todos[s]
        if o.get("portada"):
            mini = (f'<span class="proy-mini" aria-hidden="true">'
                    f'{imagen_proyecto(o, TAM_MINI, base, maxima=400, alt="")}</span>')
        else:
            mini = (f'<span class="ficha-mini {e(o.get("estilo", ""))}" aria-hidden="true">'
                    f'{e(inicial(o["titulo"]))}</span>')
        return f'<a href="../{s}/">{mini}<span><small>{rotulo}</small><b>{e(o["titulo"])}</b></span></a>'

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
<meta property="og:type" content="article">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(p['titulo'])} · {e(p['formato_texto'])} en desarrollo">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITIO}/{e(og_src)}">
<meta property="og:image:width" content="{og_an}">
<meta property="og:image:height" content="{og_al}">
<meta property="og:image:alt" content="{e(og_alt)}">
{f'<meta property="article:modified_time" content="{e(p["actualizado"])}">' if p.get("actualizado") else ""}
<meta name="twitter:card" content="summary_large_image">
{cabeza_comun(base, ["sistema.css", "proyecto.css"], ver)}
<script type="application/ld+json">
{ld_json}
</script>
</head>
<body>
{cabecera(base, "desarrollo")}

<main id="contenido" tabindex="-1">
<div class="envoltura ficha-ubicacion">
  <a class="sv-enlace ficha-volver" href="{base}#desarrollo"><svg class="sv-icono chico" aria-hidden="true" focusable="false"><use href="{base}img/iconos/sistema.svg#anterior"/></svg>Volver a Proyectos en desarrollo</a>
  <p class="sv-t-meta">{ubicacion}</p>
</div>

<article class="proy-ficha" data-identidad="proyectos">
<header class="proy-cab">
  <div class="envoltura{" con-imagen" if imagen else ""}">
    {imagen}
    <div class="proy-titulos">
      <p class="sv-t-etiqueta">En desarrollo · {e(p['formato_texto'])}</p>
      <h1 class="proy-titulo">{e(p['titulo'])}</h1>
      {f'<p class="proy-datos">{e(p["genero"])}</p>' if p.get("genero") else ""}
      {"".join(metas)}
    </div>
  </div>
</header>

<section class="bloque proy-narrativa" aria-labelledby="t-logline">
  <div class="envoltura">
    {"".join(narrativa)}
    <div class="acciones">{compartir(url, p['titulo'] + " · " + AUTOR)}</div>
  </div>
</section>

{html_bloques}

<section class="colabora" aria-labelledby="t-colabora">
  <div class="envoltura">
    <div>
      <p class="bloque-t">Desarrollo, producción y colaboraciones</p>
      <h2 class="grande" id="t-colabora">¿Creamos algo juntos?</h2>
      <p class="disp">¿Te interesa {e(p['titulo'])}? {e(disponibilidad)}</p>
    </div>
    <div class="acciones">
      <a class="boton" href="{e(mailto)}">Conversar sobre este proyecto</a>
      <span class="mail-txt">o directamente a {e(contacto)}</span>
    </div>
  </div>
</section>
</article>

<nav class="envoltura" aria-label="Otros proyectos en desarrollo">
  <div class="entre">
    {enlace_entre(anterior, "Anterior")}
    {enlace_entre(siguiente, "Siguiente")}
  </div>
  <p class="al-catalogo"><a class="boton linea" href="{base}#desarrollo">Volver a Proyectos en desarrollo</a></p>
</nav>
</main>

{visor(p['titulo']) if (p.get("galeria") or p.get("portada")) else ""}

{pie(base, ver)}
</body>
</html>
"""


# ------------------------------------------------------------ catálogo (portada, DESIGN-005)
def catalogo(fuente):
    todos = fuente["proyectos"]
    lista = historias(fuente)
    formatos = [(k, t) for k, t in FILTROS if any(todos[s]["formato"] == k for s in lista)]
    n = len(lista)
    conteo = f"{n} proyecto{'s' if n != 1 else ''} en desarrollo · {len(formatos)} formato{'s' if len(formatos) != 1 else ''}"

    filtros = ""
    if len(formatos) > 1:  # con un solo formato, filtrar no tiene sentido
        botones = [f'<button class="sv-filtro" type="button" data-filtro="todos" aria-pressed="true">Todos '
                   f'<span class="cuenta">{n}</span></button>']
        botones += [f'<button class="sv-filtro" type="button" data-filtro="{k}" aria-pressed="false">{t} '
                    f'<span class="cuenta">{sum(1 for s in lista if todos[s]["formato"] == k)}</span></button>'
                    for k, t in formatos]
        filtros = f"""
    <div class="proy-filtros" id="proy-filtros" hidden>
      <p class="proy-filtros-t" id="proy-filtros-t">Formato</p>
      <div class="sv-filtros" role="group" aria-labelledby="proy-filtros-t">{"".join(botones)}</div>
      <p class="proy-resultado"><span id="proy-cuenta" role="status" aria-live="polite">{n} de {n} proyectos</span>
        <button class="sv-enlace proy-restablecer" type="button" id="proy-restablecer" hidden>Restablecer filtros</button></p>
    </div>"""

    html = f"""<!-- PROYECTOS:INICIO (generado por herramientas/generar_proyectos.py; no editar a mano) -->
    <p class="filmo-conteo proy-conteo"><span>Historias por contar.</span><span>{e(conteo)}</span></p>{filtros}
    <ul class="sv-grilla proy-grilla" id="proy-grilla">"""
    for i, s in enumerate(lista, 1):
        p = todos[s]
        if p.get("portada"):
            tipo = e(p["portada"].get("tipo") or "Imagen del proyecto")
            figura = (f'<figure class="proy-imagen">{imagen_proyecto(p, TAM_TARJETA, minima=800, maxima=1280)}'
                      f'<figcaption class="proy-tipo">{tipo}</figcaption></figure>')
        else:  # sin imagen todavía: portada tipográfica (nunca un espacio vacío ni una imagen de muestra)
            figura = (f'<div class="proy-imagen proy-sin-imagen" aria-hidden="true"><span>{e(p["titulo"])}</span></div>')
        html += f"""
      <li data-formato="{e(p['formato'])}"><article class="sv-tarjeta proy-tarjeta">
        {figura}
        <div class="proy-cuerpo">
          <p class="proy-num" aria-hidden="true">{i:02d}</p>
          <h3><a href="proyectos/{s}/">{e(p['titulo'])}</a></h3>
          <p class="sv-t-meta">{e(datos_linea(p))}</p>
          {estado_html(p)}
          <p class="proy-logline-t">{e(p['logline'])}</p>
          <p class="proy-ver" aria-hidden="true">Ver el proyecto</p>
        </div>
      </article></li>"""
    html += """
    </ul>
    <p class="sin-proyectos" id="filtro-vacio" hidden>Todavía no hay proyectos en este formato.</p>"""
    u = fuente.get("universo_compartido")
    if u:
        x = todos[u]
        html += f"""
    <aside class="proy-universo" aria-labelledby="proy-universo-t">
      <p class="sv-t-etiqueta">{e(x['formato_texto'])}</p>
      <h3 id="proy-universo-t"><a href="proyectos/{u}/">{e(x['titulo'])}</a></h3>
      <p>{e(x['logline'])}</p>
      <a class="sv-enlace proy-universo-ver" href="proyectos/{u}/">Ver el proyecto<span class="sr"> {e(x['titulo'])}</span></a>
    </aside>"""
    html += """
    <!-- PROYECTOS:FIN -->"""
    return html


def main():
    fuente = json.loads((RAIZ / "datos/proyectos.json").read_text(encoding="utf-8"))
    orden, todos = fuente["orden"], fuente["proyectos"]
    for s in orden:
        if s not in todos:
            raise SystemExit(f"'{s}' está en 'orden' pero no en 'proyectos'.")
        if todos[s]["formato"] not in dict(FILTROS):
            raise SystemExit(f"{s}: el formato '{todos[s]['formato']}' no es válido. Opciones: "
                             + ", ".join(k for k, _ in FILTROS))
        for r in todos[s].get("relacionados", []):
            if r not in todos:
                raise SystemExit(f"{s}: el proyecto relacionado '{r}' no existe.")
    u = fuente.get("universo_compartido")
    if u and u not in todos:
        raise SystemExit(f"'universo_compartido' es '{u}', pero ese proyecto no existe.")
    for s in orden:
        if todos[s].get("portada") and not (RAIZ / todos[s]["portada"]["src"]).is_file():
            raise SystemExit(f"{s}: no encuentro la imagen {todos[s]['portada']['src']}")
    ver = version("datos/proyectos.json", "css/variables.css", "css/base.css", "css/componentes.css", "css/sistema.css",
                  "css/proyecto.css", "js/comun.js", "img/iconos/sistema.svg")

    for i, slug in enumerate(orden):
        destino = RAIZ / "proyectos" / slug / "index.html"
        destino.parent.mkdir(parents=True, exist_ok=True)
        html = pagina(slug, todos[slug], orden[i - 1], orden[(i + 1) % len(orden)], todos, fuente, ver)
        html = re.sub(r"\n{3,}", "\n\n", html)
        destino.write_text(html, encoding="utf-8")
        print("escrito", destino.relative_to(RAIZ))

    (RAIZ / "proyectos/index.html").write_text(f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Proyectos en desarrollo · {AUTOR}</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{SITIO}/#desarrollo">
<meta http-equiv="refresh" content="0; url=../#desarrollo">
</head>
<body style="background:#000;color:#F1EEE8;font-family:sans-serif">
<p><a href="../#desarrollo" style="color:#F1EEE8">Ir a los proyectos en desarrollo</a></p>
</body>
</html>
""", encoding="utf-8")
    print("escrito proyectos/index.html")

    indice = RAIZ / "index.html"
    texto = indice.read_text(encoding="utf-8")
    patron = re.compile(r"<!-- PROYECTOS:INICIO.*?<!-- PROYECTOS:FIN -->", re.S)
    if not patron.search(texto):
        raise SystemExit("No encontré las marcas PROYECTOS:INICIO / PROYECTOS:FIN en index.html")
    indice.write_text(patron.sub(lambda m: catalogo(fuente), texto), encoding="utf-8")
    print("actualizado index.html (En desarrollo)")
    escribir_sitemap()
    actualizar_versiones_portada()


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
