#!/usr/bin/env python3
"""Arma «Sobre mí»: el bloque de la portada, la página /sobre-mi/ y su versión en inglés /en/about/.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_sobre_mi.py      (también lo ejecuta generar_sitio.py)

Fuentes (no se inventa nada: todo sale de estos archivos):
    datos/sobre-mi.json    biografías, áreas, formación, reconocimientos académicos, campos opcionales
    datos/cortos.json      obras, roles y premios de cine (la línea de tiempo y los premios se arman solos)
    datos/proyectos.json   proyectos en desarrollo
    datos/servicios.json   correo y redes

Campos opcionales: si están vacíos no aparecen (galería de rodajes, experiencia, hitos, crédito de la
foto, año de la formación). El botón del currículum aparece solo si el PDF existe en la ruta indicada.
Solo usa la biblioteca estándar de Python.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (AUTOR, RAIZ, SITIO, cabecera, cabeza_comun, e, galeria, medidas_jpg, pie,  # noqa: E402
                   version, visor)

INDICE = RAIZ / "index.html"
HL = {True: ' hreflang="es"', False: ""}   # en la versión en inglés, los enlaces a páginas en castellano lo avisan


def leer(nombre):
    return json.loads((RAIZ / "datos" / nombre).read_text(encoding="utf-8"))


def cargar():
    s = leer("sobre-mi.json")
    c = leer("cortos.json")
    p = leer("proyectos.json")
    sv = leer("servicios.json")
    cortos = [dict(c["cortos"][k], slug=k) for k in c["orden"]]
    proyectos = [dict(p["proyectos"][k], slug=k) for k in p["orden"]]
    return s, cortos, proyectos, sv["contacto"]


def tr(mapa, texto, avisos):
    """Traducción de un texto fijo (rol, premio, festival…) o el original con un aviso."""
    if not texto:
        return texto
    if texto in mapa:
        return mapa[texto]
    avisos.add(f"falta la traducción al inglés de «{texto}» (agregala en datos/sobre-mi.json → en)")
    return texto


# ================================================================ datos derivados
def premios_cine(cortos):
    out = []
    for c in cortos:
        for pr in c.get("premios", []):
            out.append({"anio": pr["anio"], "premio": pr["premio"], "festival": pr["festival"],
                        "obra": c["titulo"], "slug": c["slug"], "participacion": c["participacion"]})
    return sorted(out, key=lambda x: x["anio"], reverse=True)


def linea_de_tiempo(s, cortos, proyectos, idioma, avisos):
    """Hitos con año, de más viejo a más nuevo. Cada uno: (año, tipo, html)."""
    en = idioma == "en"
    T = s["en"] if en else {}
    items = []
    for a in s["reconocimientos_academicos"]:
        nombre = a.get("premio_en") if en else a["premio"]
        otorga = (a.get("otorga_en") or a["otorga"]) if en else a["otorga"]
        detalle = (a.get("detalle_en") if en else a.get("detalle")) or ""
        items.append((a["anio"], "Research" if en else "Investigación",
                      f"<b>{e(nombre)}</b>, {e(otorga)}." + (f" {e(detalle)}" if detalle else "")))
    for c in cortos:
        rol = tr(T.get("roles", {}), c["participacion"], avisos) if en else c["participacion"]
        materia = tr(T.get("materias", {}), c.get("realizado_para", ""), avisos) if en else c.get("realizado_para", "")
        genero = tr(T.get("generos", {}), c.get("genero", ""), avisos) if en else c.get("genero", "")
        tipo = ("short film" if en else "cortometraje") + (f", {genero.lower()}" if genero else "")
        para = (f" Made for {e(materia)}." if en else f" Hecho para {e(materia)}.") if materia else ""
        enlace = f'<a href="{{base}}obra/{c["slug"]}/"{HL[en]}><i>{e(c["titulo"])}</i></a>'
        items.append((c["anio"], "Film" if en else "Obra", f"{enlace} ({tipo}). {e(rol)}.{para}"))
        for pr in c.get("premios", []):
            premio = tr(T.get("premios", {}), pr["premio"], avisos) if en else pr["premio"]
            fest = tr(T.get("festivales", {}), pr["festival"], avisos) if en else pr["festival"]
            por = "for" if en else "por"
            items.append((pr["anio"], "Award" if en else "Premio",
                          f"<b>{e(premio)}</b>. {e(fest)}, {por} <i>{e(c['titulo'])}</i>."))
    for h in s.get("hitos", []):
        texto = h.get("texto_en") if en else h.get("texto")
        if h.get("anio") and texto:
            items.append((str(h["anio"]), h.get("tipo_en" if en else "tipo") or ("Milestone" if en else "Hito"), e(texto)))
    orden_tipo = {"Investigación": 0, "Research": 0, "Obra": 1, "Film": 1, "Hito": 2, "Milestone": 2, "Premio": 3, "Award": 3}
    items.sort(key=lambda x: (x[0], orden_tipo.get(x[1], 2)))
    titulos = ", ".join(f'<a href="{{base}}proyectos/{p["slug"]}/"{HL[en]}><i>{e(p["titulo"])}</i></a>' for p in proyectos)
    hoy = ("Now", "In development", f"In development: {titulos}.") if en else ("Hoy", "En desarrollo", f"En desarrollo: {titulos}.")
    return items, hoy


# ================================================================ piezas
def retrato(s, base, idioma, grande=False):
    r = s["retrato"]
    an, al = medidas_jpg(r["src"])
    cred = r.get("credito", "").strip()
    cred_html = f'<span class="retrato-cred">{"Photo" if idioma == "en" else "Foto"}: {e(cred)}</span>' if cred else ""
    return f"""<figure class="retrato-ed{' grande' if grande else ''}">
      <div class="retrato-marco"><img src="{base}{e(r['src'])}" alt="{e(r['alt'])}" width="{an}" height="{al}" loading="{'eager' if grande else 'lazy'}" decoding="async"></div>
      <figcaption><b>{AUTOR}</b><span>Montevideo, Uruguay</span>{cred_html}</figcaption>
    </figure>"""


def lista_premios_cine(s, cortos, base, idioma, avisos):
    en = idioma == "en"
    T = s["en"]
    lis = []
    for p in premios_cine(cortos):
        premio = tr(T["premios"], p["premio"], avisos) if en else p["premio"]
        fest = tr(T["festivales"], p["festival"], avisos) if en else p["festival"]
        rol = tr(T["roles"], p["participacion"], avisos) if en else p["participacion"]
        obra = f'<a href="{base}obra/{p["slug"]}/"><em>{e(p["obra"])}</em></a>'
        por = f"For {obra} ({e(rol.lower())})." if en else f"Por {obra} ({e(rol.lower())})."
        lis.append(f'<li><span class="anio">{e(p["anio"])}</span><span><b>{e(premio)}.</b> {e(fest)}. {por}</span></li>')
    return f'<ul class="premios lista-premios cine">{"".join(lis)}</ul>'


def lista_premios_acad(s, idioma):
    en = idioma == "en"
    lis = []
    for a in s["reconocimientos_academicos"]:
        nombre = a.get("premio_en") if en else a["premio"]
        otorga = (a.get("otorga_en") or a["otorga"]) if en else a["otorga"]
        detalle = (a.get("detalle_en") if en else a.get("detalle")) or ""
        enl = a.get("enlace")
        link = (f' <a href="{e(enl["url"])}" target="_blank" rel="noopener"{HL[en]}>'
                f'{e(enl["texto_en"] if en else enl["texto"])}<span class="sr"> {"(opens in a new tab)" if en else "(se abre en otra pestaña)"}</span></a>') if enl else ""
        lis.append(f'<li><span class="anio">{e(a["anio"])}</span><span><b>{e(nombre)}</b>, {e(otorga)}.'
                   f'{" " + e(detalle) if detalle else ""}{link}</span></li>')
    return f'<ul class="premios lista-premios acad">{"".join(lis)}</ul>'


def boton_cv(s, base, idioma, clase="boton linea"):
    ruta = (s.get("curriculum") or {}).get(idioma, "")
    if not ruta or not (RAIZ / ruta).is_file():
        return ""
    texto = "Download CV (PDF)" if idioma == "en" else "Descargar currículum (PDF)"
    kb = (RAIZ / ruta).stat().st_size // 1024
    return f'<a class="{clase}" href="{base}{e(ruta)}" download>{texto}<span class="sr">, {kb} KB</span></a>'


# ================================================================ portada
def bloque_portada(s, cortos):
    es = s["es"]
    parrafos = "".join(f"<p>{e(p)}</p>" for p in es["portada"])
    cv = boton_cv(s, "", "es")
    return f"""<!-- SOBRE-MI:INICIO (generado por herramientas/generar_sobre_mi.py desde datos/sobre-mi.json y datos/cortos.json: no editar a mano) -->
<section class="seccion sobre" id="sobre-mi" aria-labelledby="sobre-t">
  <div class="envoltura sobre-grilla">
    {retrato(s, "", "es")}
    <div class="sobre-txt">
      <p class="slug">{e(es['rotulo'])}</p>
      <h2 class="titulo" id="sobre-t">{e(es['titulo'])}</h2>
      <p class="sobre-linea">{e(es['linea'])}</p>
      {parrafos}
      <h3 class="premios-t">Reconocimientos cinematográficos</h3>
      {lista_premios_cine(s, cortos, "", "es", set())}
      <h3 class="premios-t">Reconocimientos académicos y de investigación</h3>
      {lista_premios_acad(s, "es")}
      <p class="sobre-acciones"><a class="boton" href="sobre-mi/">Trayectoria completa</a> <a class="boton linea" href="en/about/" hreflang="en" lang="en">Professional profile in English</a>{" " + cv if cv else ""}</p>
    </div>
  </div>
</section>
<!-- SOBRE-MI:FIN -->"""


# ================================================================ páginas completas
def cabeza_pagina(idioma, s, base, ver, contacto, cortos):
    en = idioma == "en"
    T = s[idioma]
    url = f"{SITIO}/en/about/" if en else f"{SITIO}/sobre-mi/"
    titulo = f"{AUTOR} · {'About' if en else 'Sobre mí'}"
    desc = T["breve"]
    r = s["retrato"]
    an, al = medidas_jpg(r["src"])
    persona = {"@context": "https://schema.org", "@type": "Person", "name": AUTOR, "url": f"{SITIO}/",
               "image": f"{SITIO}/{r['src']}", "jobTitle": T["linea"].replace(" · ", ", "),
               "description": T["breve"], "address": {"@type": "PostalAddress", "addressLocality": "Montevideo", "addressCountry": "UY"},
               "alumniOf": [{"@type": "CollegeOrUniversity", "name": f["institucion"]} for f in s["formacion"] if f.get("institucion")],
               "award": [f"{p['premio']} — {p['festival']} ({p['anio']})" for p in premios_cine(cortos)],
               "sameAs": [x["url"] for x in contacto["redes"]], "email": f"mailto:{contacto['correo']}"}
    ld = json.dumps({"@context": "https://schema.org", "@type": "ProfilePage", "url": url, "inLanguage": idioma,
                     "mainEntity": persona}, ensure_ascii=False, indent=1).replace("</", "<\\/")
    alternos = (f'<link rel="alternate" hreflang="es" href="{SITIO}/sobre-mi/">\n'
                f'<link rel="alternate" hreflang="en" href="{SITIO}/en/about/">\n'
                f'<link rel="alternate" hreflang="x-default" href="{SITIO}/sobre-mi/">')
    return f"""<!DOCTYPE html>
<html lang="{idioma}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
<link rel="canonical" href="{url}">
{alternos}
<meta property="og:type" content="profile">
<meta property="og:locale" content="{'en_US' if en else 'es_UY'}">
<meta property="og:locale:alternate" content="{'es_UY' if en else 'en_US'}">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITIO}/{e(r['src'])}">
<meta property="og:image:width" content="{an}">
<meta property="og:image:height" content="{al}">
<meta property="og:image:alt" content="{e(r['alt'])}">
<meta property="profile:first_name" content="Gonzalo">
<meta property="profile:last_name" content="Palomeque">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">
{ld}
</script>
{cabeza_comun(base, ["sobre-mi.css"], ver)}
</head>
<body>
{cabecera(base, "sobre-mi") if not en else '<div lang="es">' + cabecera(base, "sobre-mi") + '</div>'}"""


def pagina(idioma, s, cortos, proyectos, contacto, ver, avisos):
    en = idioma == "en"
    base = "../../" if en else "../"
    T = s[idioma]
    L = (lambda es_, en_: en_ if en else es_)
    items, hoy = linea_de_tiempo(s, cortos, proyectos, idioma, avisos)
    por_anio = {}
    for anio, tipo, html in items:
        por_anio.setdefault(anio, []).append((tipo, html.replace("{base}", base)))
    tl = "".join(
        f'<li class="tl-anio"><h3 class="tl-a">{e(a)}</h3><ul>'
        + "".join(f'<li><span class="tl-tipo">{e(t)}</span><span>{h}</span></li>' for t, h in v) + "</ul></li>"
        for a, v in por_anio.items())
    tl += (f'<li class="tl-anio tl-hoy"><h3 class="tl-a">{e(hoy[0])}</h3><ul><li><span class="tl-tipo">{e(hoy[1])}</span>'
           f'<span>{hoy[2].replace("{base}", base)}</span></li></ul></li>')
    areas = "".join(
        f'<div class="cred-grupo"><h3>{e(g["grupo"])}</h3><ul>' + "".join(f"<li>{e(i)}</li>" for i in g["items"]) + "</ul></div>"
        for g in T["areas"])
    formacion = "".join(
        (f'<li><span class="anio">{e(f["anio"])}</span>' if f.get("anio") else '<li class="sin-anio">')
        + f'<span><b>{e(f["titulo_en"] if en else f["titulo"])}</b>, {e(f["institucion"])}.</span></li>'
        for f in s["formacion"])
    exp = s.get("experiencia") or []
    exp_html = ""
    if exp:
        filas = "".join(
            f'<li><span class="anio">{e(x.get("anio", ""))}</span><span><b>{e((x.get("rol_en") if en else x.get("rol")) or "")}</b>'
            f'{", " + e(x["organizacion"]) if x.get("organizacion") else ""}.'
            f'{" " + e((x.get("descripcion_en") if en else x.get("descripcion")) or "") if (x.get("descripcion_en") if en else x.get("descripcion")) else ""}</span></li>'
            for x in exp)
        exp_html = f"""
<section class="bloque" aria-labelledby="exp-t"><div class="envoltura">
  <h2 class="bloque-t" id="exp-t">{L("Experiencia profesional", "Professional experience")}</h2>
  <ul class="premios">{filas}</ul>
</div></section>"""
    gal = s.get("galeria_rodajes") or []
    gal_html = visor_html = ""
    if gal:
        gal_html = f"""
<section class="bloque carbon" aria-labelledby="gal-t"><div class="envoltura">
  <h2 class="bloque-t" id="gal-t">{L("En rodaje", "On set")}</h2>
  {galeria([{"src": g["src"], "alt": (g.get("alt_en") if en else g.get("alt")) or g.get("alt", "")} for g in gal], base, L("Foto", "Photo"))}
</div></section>"""
        visor_html = visor(L("rodajes", "on-set photos"))
    cv = boton_cv(s, base, idioma, "boton")
    obra = [(f"{base}#obra", L("Obra: cortometrajes", "Work: short films")),
            (f"{base}#desarrollo", L("Proyectos en desarrollo", "Projects in development")),
            (f"{base}universo/", L("Universo Xunniverse", "The Xunniverse universe")),
            (f"{base}xunniverse/", L("Jugar Xunniverse", "Play Xunniverse")),
            (f"{base}fuera-de-guion/", L("Fuera de guion: reseñas", "Fuera de guion: reviews")),
            (f"{base}cuaderno/", L("Cuaderno de guionista", "Cuaderno de guionista (screenwriter's notebook)")),
            (f"{base}#servicios", L("Servicios", "Services")), (f"{base}#contacto", L("Contacto", "Contact"))]
    obra_html = "".join(f'<li><a href="{h}"{HL[en]}>{e(t)}</a></li>' for h, t in obra)
    redes = "".join(f'<li><a href="{e(r["url"])}" target="_blank" rel="noopener">{e(r["nombre"])}'
                    f'<span class="sr"> {L("(se abre en otra pestaña)", "(opens in a new tab)")}</span></a></li>' for r in contacto["redes"])
    otro = (f'<a href="{base}sobre-mi/" hreflang="es" lang="es">Versión en español</a>' if en
            else f'<a href="{base}en/about/" hreflang="en" lang="en">English version</a>')
    nota_en = ('<p class="perfil-nota">Titles of works, festivals and institutions are kept in their original Spanish. '
               'The rest of the site is in Spanish.</p>') if en else ""
    ampliada = "".join(f"<p>{e(p)}</p>" for p in T["ampliada"])
    return f"""{cabeza_pagina(idioma, s, base, ver, contacto, cortos)}
<main id="contenido" tabindex="-1">
<header class="envoltura perfil-cab">
  <p class="volver"><a href="{base}#sobre-mi"{' hreflang="es"' if en else ''}>{L("← Volver a la portada", "← Back to the home page")}</a> <span class="perfil-idioma">{otro}</span></p>
  <p class="slug">{e(T['rotulo'])}</p>
  <p class="perfil-presenta">{L("Perfil", "Profile")}</p>
  <h1 class="perfil-nombre">{AUTOR}</h1>
  <p class="perfil-linea">{e(T['linea'])}</p>
</header>

<section class="envoltura perfil-intro" aria-label="{L('Presentación', 'Introduction')}">
  {retrato(s, base, idioma, grande=True)}
  <div class="perfil-intro-txt">
    <p class="perfil-breve">{e(T['breve'])}</p>
    <blockquote class="perfil-cita"><p>«{e(T['cita'])}»</p></blockquote>
    <p class="acciones"><a class="boton linea" href="#trayectoria">{L("Ver la trayectoria", "See the timeline")}</a>{" " + cv if cv else ""}</p>
    {nota_en}
  </div>
</section>

<section class="bloque" aria-labelledby="bio-t"><div class="envoltura perfil-bio">
  <h2 class="bloque-t" id="bio-t">{L("Biografía", "Biography")}</h2>
  <div class="perfil-bio-txt">{ampliada}</div>
</div></section>

<section class="bloque carbon" aria-labelledby="areas-t"><div class="envoltura">
  <h2 class="bloque-t" id="areas-t">{L("Áreas creativas y profesionales", "Creative and professional areas")}</h2>
  <div class="creditos">{areas}</div>
</div></section>

<section class="bloque" id="trayectoria" aria-labelledby="tl-t"><div class="envoltura">
  <h2 class="bloque-t" id="tl-t">{L("Trayectoria", "Timeline")}</h2>
  <ol class="tl">{tl}</ol>
</div></section>

<section class="bloque" aria-labelledby="cine-t"><div class="envoltura perfil-dos">
  <div>
    <h2 class="bloque-t" id="cine-t">{L("Reconocimientos cinematográficos", "Film awards")}</h2>
    {lista_premios_cine(s, cortos, base, idioma, avisos)}
  </div>
  <div>
    <h2 class="bloque-t" id="acad-t">{L("Formación, investigación y reconocimientos académicos", "Education, research and academic awards")}</h2>
    <h3 class="premios-t">{L("Formación", "Education")}</h3>
    <ul class="premios">{formacion}</ul>
    <h3 class="premios-t">{L("Investigación y reconocimientos académicos", "Research and academic awards")}</h3>
    {lista_premios_acad(s, idioma)}
  </div>
</div></section>
{exp_html}{gal_html}
<section class="bloque" aria-labelledby="links-t"><div class="envoltura perfil-dos">
  <div>
    <h2 class="bloque-t" id="links-t">{L("Mi trabajo", "My work")}</h2>
    <ul class="perfil-links">{obra_html}</ul>
  </div>
  <div>
    <h2 class="bloque-t" id="redes-t">{L("Redes y correo", "Social media and email")}</h2>
    <ul class="perfil-links">{redes}<li><a href="mailto:{e(contacto['correo'])}">{e(contacto['correo'])}</a></li></ul>
    {('<p class="acciones">' + cv + '</p>') if cv else ''}
  </div>
</div></section>
</main>
{visor_html}
{pie(base, ver)}
</body>
</html>
"""


def main():
    s, cortos, proyectos, contacto = cargar()
    avisos = set()
    ver = version("datos/sobre-mi.json", "datos/cortos.json", "css/variables.css", "css/base.css",
                  "css/componentes.css", "css/sobre-mi.css", "js/comun.js", "datos/proyectos.json", "datos/servicios.json")
    for idioma, ruta in (("es", "sobre-mi/index.html"), ("en", "en/about/index.html")):
        destino = RAIZ / ruta
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(pagina(idioma, s, cortos, proyectos, contacto, ver, avisos), encoding="utf-8")
        print("escrito", ruta)
    html = INDICE.read_text(encoding="utf-8")
    patron = re.compile(r"<!-- SOBRE-MI:INICIO.*?<!-- SOBRE-MI:FIN -->", re.S)
    if not patron.search(html):
        raise SystemExit("No encuentro las marcas <!-- SOBRE-MI:INICIO … SOBRE-MI:FIN --> en index.html.")
    nuevo = patron.sub(lambda m: bloque_portada(s, cortos), html, count=1)
    if nuevo != html:
        INDICE.write_text(nuevo, encoding="utf-8")
    print("actualizado «Sobre mí» en index.html")
    for a in sorted(avisos):
        print("  aviso:", a)
    cv = s.get("curriculum") or {}
    for idi, ruta in cv.items():
        if ruta and not (RAIZ / ruta).is_file():
            print(f"  (el botón del currículum en {idi} aparece cuando exista {ruta})")


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
