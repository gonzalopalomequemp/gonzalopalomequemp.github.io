#!/usr/bin/env python3
"""Último repaso de SEO sobre las páginas ya generadas (lo ejecuta generar_sitio.py).

- Portada: datos estructurados del sitio y de la persona (WebSite + Person), armados desde
  datos/sobre-mi.json, datos/servicios.json y datos/cortos.json.
- Todas las páginas internas: migas de pan (BreadcrumbList) para buscadores; las páginas que
  no tenían datos estructurados reciben además WebPage o CollectionPage.
- 404.html: página «no encontrada» con el diseño del sitio (GitHub Pages la usa sola).

Es idempotente: cada bloque lleva un id (ld-sitio, ld-pagina, ld-migas) y se reemplaza.
Solo usa la biblioteca estándar de Python.
"""
import html as H
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import AUTOR, CARPETAS_FUERA_DEL_SITIO, RAIZ, SITIO, cabecera, cabeza_comun, pie, version  # noqa: E402

EXCLUIR = {"xunniverse", ".git", "node_modules", "herramientas", "img", "fuentes", "cuaderno-vista-previa", "docs"} | CARPETAS_FUERA_DEL_SITIO


def ld_script(ident, datos):
    return (f'<script type="application/ld+json" id="{ident}">\n'
            + json.dumps(datos, ensure_ascii=False, indent=1).replace("</", "<\\/") + "\n</script>")


def poner(html, ident, bloque):
    """Reemplaza el bloque con ese id o lo agrega antes de </head>."""
    patron = re.compile(rf'<script type="application/ld\+json" id="{ident}">.*?</script>', re.S)
    if patron.search(html):
        return patron.sub(lambda m: bloque, html, count=1)
    return html.replace("</head>", bloque + "\n</head>", 1)


def texto(m):
    return H.unescape(re.sub(r"<[^>]+>", "", m)).strip() if m else ""


def h1_de(ruta):
    if not ruta.exists():
        return None
    t = ruta.read_text(encoding="utf-8")
    m = re.search(r"<h1\b[^>]*>(.*?)</h1>", t, re.S)
    if m:
        return re.sub(r"\s+", " ", texto(m.group(1)))
    m = re.search(r'<meta property="og:title" content="([^"]*)"', t)
    return H.unescape(m.group(1)).split(" · ")[0] if m else None


def meta(t, prop):
    m = re.search(rf'<meta (?:property|name)="{prop}" content="([^"]*)"', t)
    return H.unescape(m.group(1)) if m else ""


# ------------------------------------------------------------------ portada
def portada():
    s = json.loads((RAIZ / "datos/sobre-mi.json").read_text(encoding="utf-8"))
    c = json.loads((RAIZ / "datos/servicios.json").read_text(encoding="utf-8"))["contacto"]
    cortos = json.loads((RAIZ / "datos/cortos.json").read_text(encoding="utf-8"))
    premios = [f"{p['premio']} — {p['festival']} ({p['anio']}), por {x['titulo']}"
               for k in cortos["orden"] for x in [cortos["cortos"][k]] for p in x.get("premios", [])]
    persona = {"@type": "Person", "@id": f"{SITIO}/#persona", "name": AUTOR, "url": f"{SITIO}/",
               "image": f"{SITIO}/{s['retrato']['src']}", "jobTitle": "Guionista y realizador audiovisual",
               "description": s["es"]["breve"],
               "address": {"@type": "PostalAddress", "addressLocality": "Montevideo", "addressCountry": "UY"},
               "alumniOf": [{"@type": "CollegeOrUniversity", "name": f["institucion"]} for f in s["formacion"]],
               "award": premios, "email": f"mailto:{c['correo']}", "sameAs": [r["url"] for r in c["redes"]],
               "mainEntityOfPage": f"{SITIO}/sobre-mi/"}
    sitio = {"@type": "WebSite", "@id": f"{SITIO}/#sitio", "name": AUTOR, "url": f"{SITIO}/", "inLanguage": "es",
             "publisher": {"@id": f"{SITIO}/#persona"}}
    p = RAIZ / "index.html"
    t = p.read_text(encoding="utf-8")
    nuevo = poner(t, "ld-sitio", ld_script("ld-sitio", {"@context": "https://schema.org", "@graph": [sitio, persona]}))
    if nuevo != t:
        p.write_text(nuevo, encoding="utf-8")


# ------------------------------------------------------------------ páginas internas
def internas():
    n = 0
    for p in sorted(RAIZ.rglob("index.html")):
        rel = p.relative_to(RAIZ)
        if rel.parts[0] in EXCLUIR or len(rel.parts) < 2:
            continue
        t = p.read_text(encoding="utf-8")
        if 'name="robots" content="noindex"' in t or 'http-equiv="refresh"' in t:
            continue
        partes = rel.parts[:-1]
        migas = [{"@type": "ListItem", "position": 1, "name": "Inicio", "item": f"{SITIO}/"}]
        for i in range(1, len(partes) + 1):
            ruta = RAIZ.joinpath(*partes[:i], "index.html")
            nombre = h1_de(ruta) if i < len(partes) else (h1_de(p) or meta(t, "og:title").split(" · ")[0])
            if not nombre:
                continue   # carpeta sin página propia (por ejemplo, fuera-de-guion/resenas/)
            migas.append({"@type": "ListItem", "position": len(migas) + 1, "name": nombre,
                          "item": f"{SITIO}/{'/'.join(partes[:i])}/"})
        bloque_migas = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": migas}
        otros = re.findall(r'<script type="application/ld\+json"(?! id="ld-(?:migas|pagina)")', t)
        if otros:
            nuevo = poner(t, "ld-migas", ld_script("ld-migas", bloque_migas))
        else:
            url = f"{SITIO}/{'/'.join(partes)}/"
            listado = len(partes) <= 2 and not re.search(r"/(resenas|personajes|mundos|historias)/[^/]+/$", url)
            pagina = {"@type": "CollectionPage" if listado else "WebPage", "name": meta(t, "og:title") or h1_de(p),
                      "description": meta(t, "description"), "url": url, "inLanguage": "es",
                      "isPartOf": {"@type": "WebSite", "name": AUTOR, "url": f"{SITIO}/"},
                      "author": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"}}
            bloque_migas.pop("@context")
            nuevo = poner(t, "ld-pagina", ld_script("ld-pagina", {"@context": "https://schema.org", "@graph": [pagina, bloque_migas]}))
        if nuevo != t:
            p.write_text(nuevo, encoding="utf-8")
            n += 1
    return n


# ------------------------------------------------------------------ 404
def pagina_404():
    """GitHub Pages muestra /404.html en cualquier dirección que no existe: por eso usa rutas absolutas («/»)."""
    ver = version("css/variables.css", "css/base.css", "css/componentes.css", "js/comun.js")
    base = "/"
    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Página no encontrada · {AUTOR}</title>
<meta name="description" content="Esta dirección no existe en el sitio de {AUTOR}. Desde acá podés volver a la portada o ir a sus obras, proyectos y textos.">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#000000">
{cabeza_comun(base, [], ver)}
<style>
.e404{{padding-top:var(--bloque);padding-bottom:var(--bloque);min-height:60vh}}
.e404 .titulo{{font-size:clamp(34px,8vw,96px)}}
.e404-guion{{max-width:62ch;background:var(--hueso);color:var(--tinta);box-shadow:var(--sombra-hoja);padding:24px clamp(18px,4vw,36px);font:400 16px/1.55 var(--guion);margin:8px 0 40px}}
.e404-guion p+p{{margin-top:12px}}
.e404-guion .pj{{text-align:center;text-transform:uppercase;margin-top:16px}}
.e404-guion .dl{{text-align:center;max-width:36ch;margin:0 auto}}
.e404-links{{list-style:none;display:flex;flex-wrap:wrap;gap:12px}}
</style>
</head>
<body>
{cabecera(base, "")}
<main id="contenido" tabindex="-1">
<section class="envoltura e404" aria-labelledby="e404-t">
  <p class="slug">INT. PÁGINA – NO ENCONTRADA</p>
  <h1 class="titulo" id="e404-t">Esta escena no existe</h1>
  <div class="e404-guion" aria-label="Fragmento de guion">
    <p>Una dirección que no lleva a ningún lado. Puede que la página se haya movido o que el enlace tenga un error.</p>
    <p class="pj">Gonzalo</p>
    <p class="dl">Volvamos al principio: hay mucho para ver.</p>
  </div>
  <ul class="e404-links">
    <li><a class="boton" href="/">Ir a la portada</a></li>
    <li><a class="boton linea" href="/#obra">Obra</a></li>
    <li><a class="boton linea" href="/#desarrollo">En desarrollo</a></li>
    <li><a class="boton linea" href="/universo/">Universo Xunniverse</a></li>
    <li><a class="boton linea" href="/fuera-de-guion/">Fuera de guion</a></li>
    <li><a class="boton linea" href="/cuaderno/">Cuaderno</a></li>
    <li><a class="boton linea" href="/#contacto">Contacto</a></li>
  </ul>
</section>
</main>
{pie(base, ver)}
</body>
</html>
"""
    (RAIZ / "404.html").write_text(html, encoding="utf-8")


def main():
    portada()
    n = internas()
    pagina_404()
    print(f"SEO: datos del sitio en la portada, migas de pan en {n} páginas y 404.html")


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
