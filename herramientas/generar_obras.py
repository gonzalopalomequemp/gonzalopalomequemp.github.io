#!/usr/bin/env python3
"""Genera las páginas de obra y el catálogo a partir de datos/cortos.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_obras.py

Escribe:
  - obra/<slug>/index.html   una ficha por cortometraje (fase 2D: plantilla común «filmoteca»)
  - obra/index.html          redirige al catálogo de la portada
  - index.html               solo el bloque entre <!-- CATALOGO:INICIO --> y <!-- CATALOGO:FIN -->
                             (catálogo «Obra realizada»: obra destacada + grilla, en el orden de orden_filmoteca)
  - img/obra/                versiones responsive de los fotogramas del catálogo (fotograma_grilla)
  - sitemap.xml

Solo usa la biblioteca estándar; Pillow (opcional) crea las versiones de los fotogramas.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (actualizar_versiones_portada, AUTOR, RAIZ, SITIO, cabecera, cabeza_comun, compartir, descargas,  # noqa: E402
                   e, escribir_sitemap, galeria, medidas_jpg, pie, version, visor)
import imagenes  # noqa: E402  (versiones responsive compartidas con la filmoteca de la portada)

CARPETA_CATALOGO = "img/obra"                     # fotogramas del catálogo (fotograma_grilla)
CARPETA_FICHA = "img/portada/filmoteca"           # fotograma principal: las mismas versiones que la filmoteca de la portada
TAM_DESTACADA = "(min-width: 1024px) 680px, (min-width: 880px) 58vw, calc(100vw - 40px)"
TAM_GRILLA = "(min-width: 880px) min(46vw, 560px), calc(100vw - 40px)"
TAM_FICHA = "(min-width: 1200px) 1144px, calc(100vw - 40px)"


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
            f'style="--foco:{e(s["foco"])}"{clase}>')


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

    # B. Presentación: fotograma principal (las mismas versiones que la filmoteca de la portada)
    fp = c.get("fotograma_principal") or c["fotogramas"][0]
    fw, fh = imagenes.medidas(fp["src"])
    fotograma = imagenes.picture(imagenes.versiones(fp["src"], CARPETA_FICHA), fp["alt"], fw, fh, TAM_FICHA, base, carga="eager")

    # C. Afiche original (se amplía con el visor) — si el corto no tiene afiche, no se inventa uno
    afiche = ""
    if c.get("afiche"):
        a = c["afiche"]
        afiche = (f'<figure class="ficha-afiche"><ul class="galeria galeria-afiche"><li>'
                  f'<button type="button" data-grande="{base}{e(a["src"])}" data-alt="{e(a["alt"])}" aria-label="Ampliar el afiche: {e(a["alt"])}">'
                  f'<img src="{base}{e(a["src"])}" alt="" width="{a["ancho"]}" height="{a["alto"]}" loading="lazy" decoding="async"></button></li></ul>'
                  f'<figcaption class="sv-t-credito">Afiche original</figcaption></figure>')

    # Ficha técnica (solo datos existentes)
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

    # C. Créditos completos existentes (como al final de una película)
    creditos = "".join(
        f'<li><span class="rol">{e(x["rol"])}</span><span class="nombre">{e(x["nombre"])}</span></li>'
        for x in c["creditos"])
    bloques.append(("carbon", "Créditos", "creditos", f'<ul class="creditos">{creditos}</ul>'))

    # D. Premios y reconocimientos (solo los documentados)
    if c["premios"]:
        items = "".join(
            f'<li><span class="anio">{e(p["anio"])}</span><div><b>{e(p["premio"])}</b>'
            f'<span class="fest">{e(p["festival"])}</span></div></li>' for p in c["premios"])
        bloques.append(("", "Reconocimientos", "reconocimientos", f'<ul class="premios">{items}</ul>'))

    # E. Material audiovisual (solo si existe; sin reproducción automática)
    if c.get("trailer"):
        bloques.append(("carbon", "Tráiler", "trailer", video_embed(c["trailer"], f"Tráiler de {c['titulo']}")))
    if c.get("completo"):
        bloques.append(("", "Ver el cortometraje", "completo", video_embed(c["completo"], c["titulo"])))

    # F. Galería de fotogramas (visor accesible de js/comun.js)
    bloques.append(("carbon", "Fotogramas", "fotogramas", galeria(c["fotogramas"], base, "Fotograma")))

    if c.get("detras"):
        bloques.append(("", "Detrás de escena", "detras", galeria(c["detras"], base, "Foto de rodaje")))

    if c.get("anecdotas"):
        parrafos = "".join(f"<p>{e(p)}</p>" for p in c["anecdotas"])
        bloques.append(("", "Anécdotas", "anecdotas", f'<div class="texto">{parrafos}</div>'))

    if c.get("descargables"):
        bloques.append(("", "Descargables", "descargables", descargas(c["descargables"], base)))

    html_bloques = "\n".join(
        f'<section class="bloque {cl}" aria-labelledby="t-{ide}"><div class="envoltura">'
        f'<h2 class="bloque-t" id="t-{ide}">{e(t)}</h2>{cuerpo}</div></section>'
        for cl, t, ide, cuerpo in bloques)

    def enlace_entre(s, rotulo):
        o = datos[s]
        mini = miniatura_afiche(o, ' loading="lazy" decoding="async"').replace("{base}", base)
        return (f'<a href="../{s}/">{mini}'
                f'<span><small>{rotulo}</small><b>{e(o["titulo"])}</b></span></a>')

    posicion = datos["_orden"].index(slug) + 1
    total = len(datos["_orden"])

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
{cabeza_comun(base, ["sistema.css", "obra.css"], datos["_version"])}
<script type="application/ld+json">
{ld_json}
</script>
</head>
<body>
{cabecera(base, "obra")}

<main id="contenido" tabindex="-1">
<div class="envoltura ficha-ubicacion">
  <a class="sv-enlace ficha-volver" href="{base}#obra"><svg class="sv-icono chico" aria-hidden="true" focusable="false"><use href="{base}img/iconos/sistema.svg#anterior"/></svg>Volver a la filmoteca</a>
  <p class="sv-t-meta">Obra realizada · Filmoteca · <span aria-label="Obra {posicion} de {total}">{posicion:02d} / {total:02d}</span></p>
</div>

<article class="ficha" data-identidad="obra">
<header class="ficha-cab">
  <div class="envoltura">
    <figure class="ficha-fotograma sv-obra-imagen">{fotograma}</figure>
    <div class="ficha-titulos">
      <p class="sv-t-etiqueta">{e(genero_texto(c))} · {e(c['anio'])}</p>
      <h1 class="obra-titulo">{e(c['titulo'])}</h1>
      <p class="ficha-rol">{e(c['participacion'])}</p>
      {distincion}
    </div>
  </div>
</header>

<section class="bloque ficha-info{' sin-afiche' if not afiche else ''}" aria-labelledby="t-sinopsis">
  <div class="envoltura">
    {afiche}
    <div class="ficha-texto">
      <h2 class="bloque-t" id="t-sinopsis">Sinopsis</h2>
      <p class="sinopsis">{e(c['sinopsis'])}</p>
      <h3 class="ficha-sub">Ficha técnica</h3>
      <dl class="ficha-tecnica">{ficha}</dl>
      <div class="acciones">
        {compartir(url, c["titulo"] + " · " + AUTOR)}
      </div>
    </div>
  </div>
</section>

{html_bloques}
</article>

<nav class="envoltura" aria-label="Otros cortometrajes">
  <div class="entre">
    {enlace_entre(anterior, "Anterior")}
    {enlace_entre(siguiente, "Siguiente")}
  </div>
  <p class="al-catalogo"><a class="boton linea" href="{base}#obra">Volver a la filmoteca</a></p>
</nav>
</main>

{visor(c["titulo"])}

{pie(base, datos["_version"])}
</body>
</html>
"""


# ---------------------------------------------------------------- catálogo (portada, sección «Obra realizada»)
def datos_linea(c):
    """«2021 · Cortometraje de ficción · Guion y dirección de sonido»"""
    return " · ".join(x for x in (c["anio"], genero_texto(c), c["participacion"]) if x)


def catalogo(orden, cortos):
    """Obra destacada (la que tiene "destacado": true) + grilla con las demás, en el orden editorial."""
    destacados = [s for s in orden if cortos[s].get("destacado")]
    if len(destacados) != 1:
        raise SystemExit(f"cortos.json: tiene que haber exactamente una obra con \"destacado\": true (hay {len(destacados)})")
    destacado = destacados[0]
    d = cortos[destacado]
    total = len(orden)
    anios = sorted({int(cortos[s]["anio"]) for s in orden if str(cortos[s]["anio"]).isdigit()})
    rango = f"{anios[0]}–{anios[-1]}" if len(anios) > 1 else (str(anios[0]) if anios else "")
    conteo = f'{total} cortometraje{"s" if total != 1 else ""}' + (f" · {rango}" if rango else "")

    def foto(c):
        return c.get("fotograma_grilla") or c["fotogramas"][0]

    fd = foto(d)
    dw, dh = imagenes.medidas(fd["src"])
    imagen_d = imagenes.picture(imagenes.versiones(fd["src"], CARPETA_CATALOGO), fd["alt"], dw, dh, TAM_DESTACADA)
    premios = "".join(
        f'<li><span class="anio">{e(p["anio"])}</span><span><b>{e(p["premio"])}</b> '
        f'<span class="fest">{e(p["festival"])}</span></span></li>' for p in d["premios"])
    premios = f'<ul class="filmo-premios" aria-label="Reconocimientos">{premios}</ul>' if premios else ""
    n_d = orden.index(destacado) + 1
    bloque = f"""<!-- CATALOGO:INICIO (generado por herramientas/generar_obras.py; no editar a mano) -->
    <p class="filmo-conteo"><span>INT. FILMOTECA – CONTINUO</span><span>{e(conteo)}</span></p>
    <article class="filmo-destacada" aria-labelledby="destacada-t">
      <figure class="filmo-destacada-imagen sv-obra-imagen">{imagen_d}</figure>
      <div class="filmo-destacada-texto">
        <p class="sv-t-etiqueta"><span class="filmo-num" aria-hidden="true">{n_d:02d}</span> Obra destacada</p>
        <h3 class="filmo-destacada-titulo" id="destacada-t"><a href="obra/{destacado}/">{e(d['titulo'])}</a></h3>
        <p class="sv-t-meta">{e(datos_linea(d))}</p>
        {premios}
        <p class="filmo-sinopsis">{e(d['sinopsis'])}</p>
        <a class="boton" href="obra/{destacado}/">Ver la ficha<span class="sr"> de {e(d['titulo'])}</span></a>
      </div>
    </article>
    <h3 class="cartelera-t">También en cartelera</h3>
    <ul class="sv-grilla filmo-grilla">"""
    for n, s in enumerate(orden, 1):
        if s == destacado:
            continue
        c = cortos[s]
        f = foto(c)
        w, h = imagenes.medidas(f["src"])
        img = imagenes.picture(imagenes.versiones(f["src"], CARPETA_CATALOGO), f["alt"], w, h, TAM_GRILLA)
        reconoc = "".join(f'<p class="sv-obra-premio"><b>{e(p["anio"])}</b> {e(p["premio"])}</p>' for p in c["premios"])
        bloque += f"""
      <li><article class="sv-obra">
        <div class="sv-obra-imagen">{img}</div>
        <p class="sv-obra-num" aria-hidden="true">{n:02d}</p>
        <h4><a href="obra/{s}/">{e(c['titulo'])}</a></h4>
        <p class="sv-obra-datos">{e(datos_linea(c))}</p>{reconoc}
        <p class="filmo-ver" aria-hidden="true">Ver la ficha</p>
      </article></li>"""
    bloque += """
    </ul>
    <!-- CATALOGO:FIN -->"""
    return bloque


def main():
    fuente = json.loads((RAIZ / "datos/cortos.json").read_text(encoding="utf-8"))
    cortos = fuente["cortos"]
    orden = fuente.get("orden_filmoteca") or fuente["orden"]  # orden editorial de la filmoteca
    if sorted(orden) != sorted(fuente["orden"]):
        raise SystemExit("cortos.json: orden_filmoteca tiene que incluir exactamente los mismos cortos que «orden»")
    ver = version("datos/cortos.json", "css/variables.css", "css/base.css", "css/componentes.css", "css/sistema.css",
                  "css/obra.css", "js/comun.js", "img/iconos/sistema.svg")
    datos = dict(cortos, _version=ver, _orden=orden)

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

    escribir_sitemap()
    actualizar_versiones_portada()

if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
