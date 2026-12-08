#!/usr/bin/env python3
"""Regenera todo el sitio en un paso. Es lo único que hace falta ejecutar después de
editar cualquier dato (cortos, proyectos, descubrimientos, Fuera de guion) o cualquier CSS/JS.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_sitio.py

Hace, en orden:
  1. obra/          ← datos/cortos.json
  2. proyectos/     ← datos/proyectos.json
  3. fuera-de-guion/← descubrimientos.js + datos/fuera-de-guion.json
  4. universo/      ← datos/universo/*.json + xunniverse/data/cards.json (solo lectura)
  5. cuaderno/      ← contenido/cuaderno/articulos/*.md + datos/cuaderno.json
     laboratorio/   ← datos/laboratorio.json (herramientas en js/lab-*.js)
  6. Filmoteca de la primera pantalla ← datos/cortos.json (generar_portada.py)
     Servicios, Contacto y Sobre mí (portada, /sobre-mi/ y /en/about/) ← datos/servicios.json, datos/sobre-mi.json
  7. versiones WebP de las imágenes y <picture> en todas las páginas (optimizar_imagenes.py)
  8. datos estructurados del sitio, migas de pan y 404.html (seo.py)
  9. sitemap.xml y las versiones (?v=) de los CSS y JS que carga index.html

Si detecta que alguien editó a mano un archivo generado, se detiene sin tocar nada
(ver herramientas/proteccion.py; para descartar esas ediciones: --forzar).

No toca xunniverse/. Solo usa la biblioteca estándar de Python (Pillow es opcional:
sirve para crear imágenes para compartir de proyectos nuevos).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comun  # noqa: E402
import proteccion  # noqa: E402
import generar_cuaderno  # noqa: E402
import generar_fuera_de_guion  # noqa: E402
import generar_laboratorio  # noqa: E402
import generar_obras  # noqa: E402
import generar_portada  # noqa: E402
import generar_proyectos  # noqa: E402
import generar_servicios  # noqa: E402
import generar_sobre_mi  # noqa: E402
import generar_universo  # noqa: E402
import optimizar_imagenes  # noqa: E402
import seo  # noqa: E402

if __name__ == "__main__":
    proteccion.exigir(sys.argv)  # se detiene si alguien editó a mano un archivo generado
    for nombre, modulo in (("Obra", generar_obras), ("En desarrollo", generar_proyectos),
                           ("Fuera de guion", generar_fuera_de_guion), ("Universo Xunniverse", generar_universo), ("Cuaderno de guionista", generar_cuaderno),
                           ("Laboratorio creativo", generar_laboratorio)):
        print(f"\n== {nombre}")
        modulo.main([]) if modulo is generar_cuaderno else modulo.main()
    print("\n== Portada")
    generar_portada.main()
    generar_servicios.main()
    generar_sobre_mi.main()
    print("\n== Imágenes (WebP y tamaños)")
    optimizar_imagenes.main([])
    print("\n== SEO (datos estructurados, migas de pan, 404)")
    seo.main()
    comun.actualizar_cabecera_portada()
    comun.actualizar_versiones_portada()
    comun.escribir_sitemap()
    proteccion.registrar()
    print("\nListo. Revisá los cambios y publicalos con commit y push.")
