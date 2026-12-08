#!/usr/bin/env python3
"""Filmoteca de la primera pantalla de la portada (index.html) ← datos/cortos.json.

Arma el bloque <!-- FILMOTECA:INICIO --> … <!-- FILMOTECA:FIN --> de index.html:
un fotograma por corto, en el orden de «filmoteca» (el primero es el fotograma inicial),
con su crédito («Fotograma de Pulseada (2020)»), la numeración y el enlace a la ficha.
Cada corto usa su «fotograma_principal» ({ "src": "img/….jpg", "alt": "…" }).

Imágenes: herramientas/imagenes.py crea en img/portada/filmoteca/ las versiones de 800, 1280
y 1920 px (sin ampliar, recortar ni estirar; ver ese módulo).

Uso:  python3 herramientas/generar_portada.py   (también lo corre generar_sitio.py)
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import RAIZ, e  # noqa: E402

import imagenes  # noqa: E402  (versiones responsive compartidas con generar_obras.py)

DATOS = RAIZ / "datos" / "cortos.json"
CARPETA = "img/portada/filmoteca"
# Ancho que ocupa la imagen: en escritorio, la columna derecha (≈57 % del contenido, máx. 1200 px);
# en tableta y móvil, todo el ancho menos los márgenes.
TAMANOS = "(min-width: 1024px) min(52vw, 640px), calc(100vw - 40px)"
BLOQUE = re.compile(r"(<!-- FILMOTECA:INICIO\b.*?-->)(.*?)(<!-- FILMOTECA:FIN -->)", re.S)


def versiones(src):
    return imagenes.versiones(src, CARPETA)


def cuadro(n, total, slug, corto, vers, ancho, alto):
    foto = corto["fotograma_principal"]
    titulo, anio = corto["titulo"], corto["anio"]
    juego = lambda ext: ", ".join(f"{r}.{ext} {w}w" for w, _, r in vers)  # noqa: E731
    medio = next((r for w, _, r in vers if w >= 1280), vers[-1][2])
    inicial = n == 1
    # El primero carga enseguida (es la imagen principal); los demás, recién cuando se muestran.
    carga = 'fetchpriority="high" decoding="async"' if inicial else 'loading="lazy" decoding="async"'
    return f"""      <div class="fil-cuadro{' activo' if inicial else ''}" id="fil-{n}" role="group" aria-roledescription="fotograma" aria-label="{n} de {total}: {e(titulo)}"{'' if inicial else ' hidden'} data-obra="{e(titulo)}" data-anio="{e(anio)}">
        <div class="fil-imagen">
          <picture>
            <source type="image/webp" srcset="{juego('webp')}" sizes="{TAMANOS}">
            <img src="{medio}.jpg" srcset="{juego('jpg')}" sizes="{TAMANOS}" width="{ancho}" height="{alto}" alt="{e(foto['alt'])}" {carga}>
          </picture>
        </div>
        <p class="fil-pie"><span class="fil-num" aria-hidden="true">{n:02d} / {total:02d}</span><span class="fil-credito">Fotograma de <i>{e(titulo)}</i> ({e(anio)})</span><a class="fil-ficha" href="obra/{slug}/">Ver ficha<span class="sr"> de {e(titulo)}</span></a></p>
      </div>"""


def bloque(datos):
    orden = datos.get("filmoteca") or []
    cortos = datos["cortos"]
    elegidos = []
    for slug in orden:
        if slug not in cortos:
            raise SystemExit(f"filmoteca: «{slug}» no está en datos/cortos.json")
        if not (cortos[slug].get("fotograma_principal") or {}).get("src"):
            raise SystemExit(f"filmoteca: «{slug}» no tiene fotograma_principal")
        if not (RAIZ / "obra" / slug / "index.html").is_file():  # la arma generar_obras.py, que corre antes
            raise SystemExit(f"filmoteca: no existe la ficha obra/{slug}/ (ejecutá generar_sitio.py)")
        elegidos.append(slug)
    if not elegidos:
        return ""
    total = len(elegidos)
    cuadros, puntos = [], []
    for n, slug in enumerate(elegidos, 1):
        c = cortos[slug]
        vers = versiones(c["fotograma_principal"]["src"])
        W, H = imagenes.medidas(c["fotograma_principal"]["src"])
        cuadros.append(cuadro(n, total, slug, c, vers, W, H))
        puntos.append(f'<li><button class="fil-punto" type="button" aria-controls="fil-{n}" aria-label="{e(c["titulo"])} ({e(c["anio"])})"'
                      f'{" aria-current=" + chr(34) + "true" + chr(34) if n == 1 else ""}></button></li>')
    return f"""
<section class="filmoteca" aria-roledescription="carrusel" aria-labelledby="filmoteca-t">
  <h2 class="fil-titulo" id="filmoteca-t">Historias en pantalla.</h2>
  <div class="fil-marco">
    <div class="fil-lista" id="fil-lista">
{chr(10).join(cuadros)}
    </div>
  </div>
  <div class="fil-controles solo-js">
    <button class="fil-flecha" type="button" data-paso="-1" aria-controls="fil-lista" aria-label="Fotograma anterior"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
    <ol class="fil-puntos">{"".join(puntos)}</ol>
    <button class="fil-flecha" type="button" data-paso="1" aria-controls="fil-lista" aria-label="Fotograma siguiente"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
  </div>
  <p class="sr" id="fil-estado" aria-live="polite"></p>
</section>
"""


def main():
    datos = json.loads(DATOS.read_text(encoding="utf-8"))
    indice = RAIZ / "index.html"
    html = indice.read_text(encoding="utf-8")
    if not BLOQUE.search(html):
        raise SystemExit("index.html: falta el bloque <!-- FILMOTECA:INICIO --> … <!-- FILMOTECA:FIN -->")
    nuevo = BLOQUE.sub(lambda m: m.group(1) + bloque(datos) + m.group(3), html, count=1)
    if nuevo != html:
        indice.write_text(nuevo, encoding="utf-8")
    print(f"filmoteca de la portada: {len(datos.get('filmoteca') or [])} fotogramas")


if __name__ == "__main__":
    main()
