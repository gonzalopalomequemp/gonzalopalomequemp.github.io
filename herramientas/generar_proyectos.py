#!/usr/bin/env python3
"""Genera las páginas de proyectos en desarrollo a partir de datos/proyectos.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_proyectos.py

Escribe:
  - proyectos/<slug>/index.html   una página por proyecto
  - proyectos/index.html          redirige a la sección «En desarrollo» de la portada
  - img/proyectos/og/<slug>.jpg   imagen para compartir en redes (solo si falta y hay Pillow)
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
from comun import (actualizar_versiones_portada, AUTOR, OG_POR_DEFECTO, RAIZ, SITIO, cabecera, cabeza_comun,  # noqa: E402
                   compartir, descargas, e, escribir_sitemap, fecha_larga, galeria,
                   medidas_jpg, pie, version, visor)

FILTROS = [("largometraje", "Largometraje"), ("cortometraje", "Cortometraje"), ("serie", "Serie"),
           ("novela", "Novela"), ("comic", "Cómic"), ("otros", "Otros formatos")]
TAMANOS = {"grande": "ancha", "media": "media", "chica": "chica"}


def etiqueta(p):
    """«Largometraje. Drama romántico de época» (como estaba en la portada)."""
    return f"{p['formato_texto']}. {p['genero']}" if p.get("genero") else p["formato_texto"]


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


# ------------------------------------------------------------ página de proyecto
def pagina(slug, p, anterior, siguiente, todos, general, contacto, ver):
    base = "../../"
    url = f"{SITIO}/proyectos/{slug}/"
    titulo_doc = f"{p['titulo']} · {p['formato_texto']} en desarrollo · {AUTOR}"
    desc = p["logline"] if len(p["logline"]) <= 160 else p["logline"][:157].rsplit(" ", 1)[0] + "…"

    og = imagen_og(slug, p)
    if og:
        og_src, (og_an, og_al) = og, medidas_jpg(og)
        og_alt = f"{p['titulo']}: {p['formato_texto'].lower()} en desarrollo de {AUTOR}"
    elif p.get("portada"):
        og_src = p["portada"]["src"]
        og_an, og_al = medidas_jpg(og_src)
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
        ld["image"] = f"{SITIO}/{p['portada']['src']}"
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")

    estilo = p.get("estilo", "")
    metas = []
    if p.get("estado"):
        metas.append(f'<li class="estado-proy"><span class="sr">Estado: </span>{e(p["estado"])}</li>')
    if p.get("actualizado"):
        metas.append(f'<li>Actualizado el <time datetime="{e(p["actualizado"])}">'
                     f'{fecha_larga(p["actualizado"])}</time></li>')
    metas_html = f'<ul class="metas">{"".join(metas)}</ul>' if metas else ""

    genero = ""
    if p.get("genero"):
        g = e(p["genero"])
        genero = f'<p class="proy-genero">{f"<span class=trama-txt>{g}</span>" if estilo == "trama" else g}</p>'
    titulo_h1 = e(p["titulo"])
    if estilo == "trama":
        titulo_h1 = f'<span class="trama-txt">{titulo_h1}</span>'

    portada = ""
    if p.get("portada"):
        an, al = medidas_jpg(p["portada"]["src"])
        portada = (f'<figure class="portada-proy"><img src="{base}{e(p["portada"]["src"])}" '
                   f'alt="{e(p["portada"]["alt"])}" width="{an}" height="{al}" fetchpriority="high"></figure>')

    bloques = []
    if p.get("sinopsis"):
        parrafos = "".join(f"<p>{e(x)}</p>" for x in p["sinopsis"])
        bloques.append(("", "Sinopsis", "sinopsis", f'<div class="texto largo">{parrafos}</div>'))
    if p.get("referencias"):
        items = "".join(
            f'<li><b>{e(r["titulo"])}</b>'
            + (f'<span class="autor">{e(r["autor"])}</span>' if r.get("autor") else "")
            + (f'<p>{e(r["nota"])}</p>' if r.get("nota") else "") + "</li>"
            for r in p["referencias"])
        bloques.append(("carbon", "Referencias artísticas", "referencias", f'<ul class="referencias">{items}</ul>'))
    if p.get("galeria"):
        bloques.append(("", "Galería conceptual", "galeria", galeria(p["galeria"], base, "Imagen conceptual")))
    if p.get("descargables"):
        bloques.append(("carbon", "Materiales descargables", "descargables", descargas(p["descargables"], base)))
    if p.get("relacionados"):
        items = "".join(
            f'<li><a href="../{r}/"><small>{e(todos[r]["formato_texto"])}</small><b>{e(todos[r]["titulo"])}</b></a></li>'
            for r in p["relacionados"] if r in todos)
        bloques.append(("", "Proyectos relacionados", "relacionados", f'<ul class="relacionados">{items}</ul>'))

    html_bloques = "\n".join(
        f'<section class="bloque {cl}" aria-labelledby="t-{ide}"><div class="envoltura">'
        f'<h2 class="bloque-t" id="t-{ide}">{e(t)}</h2>{cuerpo}</div></section>'
        for cl, t, ide, cuerpo in bloques)

    asunto = f"{p['titulo']}: propuesta de desarrollo, producción o colaboración"
    cuerpo = (f"Hola, Gonzalo:\n\nMe interesa el proyecto «{p['titulo']}» ({p['formato_texto'].lower()}).\n\n"
              "Quién soy y qué propongo:\n\n")
    mailto = f"mailto:{contacto}?subject={quote(asunto)}&body={quote(cuerpo)}"
    disponibilidad = p.get("colaboracion") or general

    def enlace_entre(s, rotulo):
        o = todos[s]
        return (f'<a href="../{s}/"><span class="ficha-mini {e(o.get("estilo", ""))}" aria-hidden="true">'
                f'{e(inicial(o["titulo"]))}</span><span><small>{rotulo}</small><b>{e(o["titulo"])}</b></span></a>')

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
{cabeza_comun(base, ["proyecto.css"], ver)}
<script type="application/ld+json">
{ld_json}
</script>
</head>
<body>
{cabecera(base, "desarrollo")}

<main id="contenido" tabindex="-1">
<div class="envoltura volver"><a href="{base}#desarrollo">← Volver a En desarrollo</a></div>

<article>
<header class="proy-cab">
  <div class="envoltura">
    <div class="panel {e(estilo)}{" con-portada" if portada else ""}">
      <div>
        <p class="rotulo">En desarrollo · {e(p['formato_texto'])}</p>
        <h1 class="proy-titulo">{titulo_h1}</h1>
        {genero}
        {metas_html}
        <p class="globo"><b>Logline</b>{e(p['logline'])}</p>
      </div>
      {portada}
    </div>
  </div>
</header>

{html_bloques}

<section class="colabora" aria-labelledby="t-colabora">
  <div class="envoltura">
    <div>
      <p class="bloque-t">Desarrollo, producción y colaboraciones</p>
      <h2 class="grande" id="t-colabora">¿Te interesa {e(p['titulo'])}?</h2>
      <p class="disp">{e(disponibilidad)}</p>
    </div>
    <div class="acciones">
      <a class="boton" href="{e(mailto)}">Escribime sobre este proyecto</a>
      {compartir(url, p['titulo'] + " · " + AUTOR)}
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
  <p class="al-catalogo"><a class="boton" href="{base}#desarrollo">Ver todos los proyectos</a></p>
</nav>
</main>

{visor(p['titulo']) if p.get("galeria") else ""}

{pie(base, ver)}
</body>
</html>
"""


# ------------------------------------------------------------ catálogo (portada)
def catalogo(orden, todos):
    cuentas = {k: sum(1 for s in orden if todos[s]["formato"] == k) for k, _ in FILTROS}
    botones = [f'<button type="button" data-filtro="todos" aria-pressed="true">Todos '
               f'<span class="cuenta">{len(orden)}</span></button>']
    botones += [f'<button type="button" data-filtro="{k}" aria-pressed="false">{t} '
                f'<span class="cuenta">{cuentas[k]}</span></button>' for k, t in FILTROS]
    html = f"""<!-- PROYECTOS:INICIO (generado por herramientas/generar_proyectos.py; no editar a mano) -->
    <div class="formatos" role="group" aria-label="Filtrar proyectos por formato" hidden>
      {"".join(botones)}
    </div>
    <p class="sr" id="filtro-estado" role="status" aria-live="polite"></p>
    <ul class="vinetas" id="vinetas">"""
    for s in orden:
        p = todos[s]
        clases = " ".join(x for x in ("vineta", TAMANOS.get(p.get("tamano"), "chica"), p.get("estilo", "")) if x)
        imagen = ""
        if p.get("portada"):
            an, al = medidas_jpg(p["portada"]["src"])
            imagen = (f'<span class="vineta-img"><img src="{e(p["portada"]["src"])}" alt="" '
                      f'width="{an}" height="{al}" loading="lazy"></span>')
        estado = f'<span class="vineta-estado">{e(p["estado"])}</span>' if p.get("estado") else ""
        html += f"""
      <li class="{clases}" data-formato="{e(p['formato'])}">
        {imagen}<div><p class="genero">{e(etiqueta(p))}</p><h3><a href="proyectos/{s}/">{e(p['titulo'])}</a></h3></div>
        <p class="pista">{e(p['logline'])}</p>
        <p class="vineta-pie">{estado}<span class="ver" aria-hidden="true">Ver proyecto →</span></p>
      </li>"""
    html += """
    </ul>
    <p class="sin-proyectos" id="filtro-vacio" hidden>Todavía no hay proyectos en este formato.</p>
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
    ver = version("datos/proyectos.json", "css/variables.css", "css/base.css", "css/componentes.css", "css/proyecto.css", "js/comun.js")

    for i, slug in enumerate(orden):
        destino = RAIZ / "proyectos" / slug / "index.html"
        destino.parent.mkdir(parents=True, exist_ok=True)
        html = pagina(slug, todos[slug], orden[i - 1], orden[(i + 1) % len(orden)], todos,
                      fuente["colaboracion_general"], fuente["contacto"], ver)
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
    indice.write_text(patron.sub(lambda m: catalogo(orden, todos), texto), encoding="utf-8")
    print("actualizado index.html (En desarrollo)")
    escribir_sitemap()
    actualizar_versiones_portada()


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
