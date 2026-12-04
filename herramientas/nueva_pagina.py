#!/usr/bin/env python3
"""Crea una página nueva con la misma cabecera, menú, estilos y pie que el resto del sitio.

Uso (desde la raíz del repositorio):
    python3 herramientas/nueva_pagina.py <carpeta> "<Título>" [--seccion ancla] [--css hoja.css]

Ejemplos:
    python3 herramientas/nueva_pagina.py prensa "Prensa"
    python3 herramientas/nueva_pagina.py servicios/guion "Guion por encargo" --seccion servicios

Crea <carpeta>/index.html (la dirección será .../<carpeta>/) y no pisa nada que ya exista.
Después, escribí el contenido dentro de <main>. Si la página necesita estilos propios,
creá css/<hoja>.css y pasala con --css; todo lo demás ya está en los componentes comunes.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (AUTOR, RAIZ, SITIO, cabecera, cabeza_comun, e,  # noqa: E402
                   escribir_sitemap, pie, version)


def main():
    a = argparse.ArgumentParser(description="Crea una página nueva del sitio.")
    a.add_argument("carpeta", help="carpeta de la página, ej.: prensa o servicios/guion")
    a.add_argument("titulo", help="título visible de la página")
    a.add_argument("--seccion", default="", help="ancla del menú que queda marcada (obra, desarrollo, servicios…)")
    a.add_argument("--css", default="", help="hoja de estilos propia dentro de css/ (opcional)")
    a.add_argument("--descripcion", default="", help="texto para buscadores y redes (opcional)")
    args = a.parse_args()

    carpeta = args.carpeta.strip("/")
    if not carpeta or carpeta.startswith(("xunniverse", ".")) or ".." in carpeta:
        raise SystemExit("Elegí otra carpeta (xunniverse/ no se toca).")
    destino = RAIZ / carpeta / "index.html"
    if destino.exists():
        raise SystemExit(f"{carpeta}/index.html ya existe: no lo piso.")
    hojas = [args.css] if args.css else []
    if args.css and not (RAIZ / "css" / args.css).exists():
        raise SystemExit(f"No existe css/{args.css}. Crealo primero o sacá --css.")

    base = "../" * (carpeta.count("/") + 1)
    url = f"{SITIO}/{carpeta}/"
    desc = args.descripcion or f"{args.titulo} · {AUTOR}"
    ver = version("css/variables.css", "css/base.css", "css/componentes.css", "js/comun.js")
    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(args.titulo)} · {AUTOR}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(args.titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITIO}/img/portada/hojeos-3-1280.jpg">
<meta name="twitter:card" content="summary_large_image">
{cabeza_comun(base, hojas, ver)}
</head>
<body>
{cabecera(base, args.seccion)}

<main id="contenido" tabindex="-1">
<div class="envoltura volver"><a href="{base}">← Volver al inicio</a></div>
<section class="bloque" aria-labelledby="titulo-pagina">
  <div class="envoltura">
    <p class="rotulo">{e(AUTOR)}</p>
    <h1 class="titulo" id="titulo-pagina">{e(args.titulo)}</h1>
    <p class="intro">Escribí acá el contenido de la página.</p>
  </div>
</section>
</main>

{pie(base, ver)}
</body>
</html>
"""
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(html, encoding="utf-8")
    print(f"creada {carpeta}/index.html → {url}")
    escribir_sitemap()


if __name__ == "__main__":
    main()
