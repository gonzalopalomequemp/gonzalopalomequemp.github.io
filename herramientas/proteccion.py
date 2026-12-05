#!/usr/bin/env python3
"""Protección contra la sobrescritura accidental de ediciones manuales.

Las páginas de obra/, proyectos/, fuera-de-guion/, universo/, cuaderno/, laboratorio/,
sobre-mi/ y en/, además de 404.html, sitemap.xml y los bloques marcados de index.html
(<!-- NOMBRE:INICIO ... --> … <!-- NOMBRE:FIN -->), se GENERAN a partir de datos/,
descubrimientos.js y contenido/. Si alguien los edita a mano, la próxima generación
borra el cambio sin avisar.

Para evitarlo:
  - Al terminar cada generación se guarda la huella (SHA-256) de cada archivo generado
    en herramientas/huellas_generadas.json.
  - Antes de generar, se comparan los archivos con esas huellas. Si alguno cambió a mano,
    la generación se DETIENE y muestra la lista, sin tocar nada.
  - Las páginas generadas llevan un comentario al principio que lo advierte.

Uso:
    python3 herramientas/proteccion.py verificar   # lista ediciones manuales (sale con código 1 si hay)
    python3 herramientas/proteccion.py registrar   # guarda las huellas del estado actual

Si de verdad querés descartar las ediciones manuales y regenerar igual:
    python3 herramientas/generar_sitio.py --forzar
(Antes de sobrescribir, copia los archivos editados a ediciones-manuales-respaldo/<fecha>/.)
"""
import hashlib
import json
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MANIFIESTO = RAIZ / "herramientas" / "huellas_generadas.json"
RESPALDO = RAIZ / "ediciones-manuales-respaldo"
CARPETAS = ("obra", "proyectos", "fuera-de-guion", "universo", "cuaderno", "laboratorio", "sobre-mi", "en")
ARCHIVOS = ("404.html", "sitemap.xml")
EXTENSIONES = {".html", ".js", ".xml"}
AVISO = ("<!-- Página GENERADA por herramientas/generar_sitio.py. No la edites a mano: el próximo «generar» "
         "se detendría para no pisar tu cambio. Editá los datos (datos/, descubrimientos.js o contenido/) y volvé a generar. "
         "Ver README, sección «Qué se genera y qué se edita a mano». -->")
BLOQUE = re.compile(r"<!-- ([A-ZÁÉÍÓÚÑ-]+):INICIO\b.*?-->(.*?)<!-- \1:FIN -->", re.S)


def _sha(texto):
    return hashlib.sha256(texto.encode("utf-8")).hexdigest()


def archivos_generados():
    """Rutas (relativas a la raíz) de los archivos generados enteros."""
    rutas = []
    for c in CARPETAS:
        for p in sorted((RAIZ / c).rglob("*")):
            if p.is_file() and p.suffix in EXTENSIONES:
                rutas.append(p.relative_to(RAIZ).as_posix())
    rutas += [a for a in ARCHIVOS if (RAIZ / a).is_file()]
    return rutas


def huellas_actuales():
    h = {r: _sha((RAIZ / r).read_text(encoding="utf-8")) for r in archivos_generados()}
    portada = (RAIZ / "index.html").read_text(encoding="utf-8")
    for nombre, contenido in BLOQUE.findall(portada):
        h[f"index.html#{nombre}"] = _sha(contenido)
    return h


def marcar_paginas():
    """Agrega el comentario de advertencia a las páginas HTML generadas que no lo tengan."""
    for r in archivos_generados():
        if not r.endswith(".html"):
            continue
        p = RAIZ / r
        t = p.read_text(encoding="utf-8")
        if AVISO in t:
            continue
        if t.lstrip().lower().startswith("<!doctype html>"):
            i = t.lower().index("<!doctype html>") + len("<!doctype html>")
            t = t[:i] + "\n" + AVISO + t[i:]
        else:
            t = AVISO + "\n" + t
        p.write_text(t, encoding="utf-8")


def verificar():
    """Devuelve la lista de archivos (o bloques de index.html) editados a mano desde la última generación."""
    if not MANIFIESTO.exists():
        return []
    guardadas = json.loads(MANIFIESTO.read_text(encoding="utf-8")).get("huellas", {})
    actuales = huellas_actuales()
    return sorted(r for r, h in guardadas.items() if r in actuales and actuales[r] != h)


def registrar():
    marcar_paginas()
    h = huellas_actuales()
    MANIFIESTO.write_text(json.dumps({
        "_ayuda": "Huellas de los archivos generados. Las escribe generar_sitio.py; no editar. Ver herramientas/proteccion.py.",
        "huellas": dict(sorted(h.items()))}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    return len(h)


def respaldar(editados):
    destino = RESPALDO / datetime.now().strftime("%Y%m%d-%H%M%S")
    for r in editados:
        archivo = r.split("#")[0]
        (destino / archivo).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RAIZ / archivo, destino / archivo)
    return destino


def exigir(argv):
    """Para usar al principio de cada generador. Detiene la ejecución si hay ediciones manuales,
    salvo que se pase --forzar (en ese caso respalda los archivos editados y sigue)."""
    forzar = "--forzar" in argv
    while "--forzar" in argv:
        argv.remove("--forzar")  # que el generador no lo confunda con uno de sus argumentos
    editados = verificar()
    if not editados:
        return
    if forzar:
        destino = respaldar(editados)
        print(f"(--forzar) {len(editados)} archivo(s) editado(s) a mano se copiaron a {destino.relative_to(RAIZ)} y se van a sobrescribir.")
        return
    print("\nALTO: estos archivos generados se editaron a mano desde la última generación:")
    for r in editados[:40]:
        print("   ", r)
    if len(editados) > 40:
        print(f"    … y {len(editados) - 40} más")
    print("\nSi regenero ahora, esos cambios se pierden. Opciones:\n"
          "  1. Pasá el cambio al archivo de datos que corresponde (datos/, descubrimientos.js o contenido/),\n"
          "     descartá la edición manual (en GitHub Desktop: clic derecho → Discard changes) y volvé a generar.\n"
          "  2. Si querés descartar las ediciones manuales igual: python3 herramientas/generar_sitio.py --forzar\n"
          "     (se guarda una copia en ediciones-manuales-respaldo/ antes de sobrescribir).\n"
          "Nada se modificó.")
    sys.exit(1)


if __name__ == "__main__":
    orden = sys.argv[1] if len(sys.argv) > 1 else "verificar"
    if orden == "registrar":
        print(f"huellas guardadas: {registrar()} archivos y bloques generados")
    else:
        ed = verificar()
        print("sin ediciones manuales en archivos generados" if not ed else "editados a mano:\n  " + "\n  ".join(ed))
        sys.exit(1 if ed else 0)
