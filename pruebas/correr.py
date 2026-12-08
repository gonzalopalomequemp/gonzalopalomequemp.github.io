#!/usr/bin/env python3
"""Corre todas las pruebas y deja un resumen en pruebas/resultados/RESUMEN.md.

    python3 pruebas/correr.py              # todo menos Lighthouse, con regresión visual (unos 15 minutos)
    python3 pruebas/correr.py --rapido     # estático, consistencia, funcionales y laboratorio (2–3 minutos)
    python3 pruebas/correr.py --completo   # todo, con regeneración en copia y Lighthouse (30–45 minutos)

Sale con código 0 si no hubo fallas (los «sin verificar» y las observaciones no cuentan como fallas).
"""
import json
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import entorno  # noqa: E402

rapido = "--rapido" in sys.argv
completo = "--completo" in sys.argv
SUITES = [("estatico", []), ("consistencia", ["--regenerar"] if completo else []), ("funcionales", []), ("laboratorio", [])]
if not rapido:
    SUITES += [("navegador", []), ("visual", []), ("guia_sistema", []), ("filmoteca_obra", []), ("proyectos_desarrollo", []), ("xunniverse", [])]
if completo:
    SUITES += [("lighthouse", [])]

filas, fallo = [], False
for nombre, extra in SUITES:
    t0 = time.time()
    res = subprocess.run([sys.executable, str(AQUI / f"{nombre}.py")] + extra)
    archivo = entorno.RESULTADOS / f"{nombre}.json"
    tot = json.loads(archivo.read_text(encoding="utf-8"))["totales"] if archivo.exists() else {}
    filas.append((nombre, tot, res.returncode, round(time.time() - t0)))
    fallo |= res.returncode != 0

lineas = [f"# Resumen de pruebas — {datetime.now():%Y-%m-%d %H:%M}", "",
          "| Suite | OK | Fallas | Sin verificar | Observaciones | Segundos |", "|---|---|---|---|---|---|"]
for nombre, t, rc, seg in filas:
    fallas = t.get("FALLA", "?") if rc in (0, 1) else f"error (código {rc})"
    lineas.append(f"| {nombre} | {t.get('OK', '?')} | {fallas} | {t.get('NO VERIFICADO', 0)} | {t.get('OBSERVACIÓN', 0)} | {seg} |")
lineas += ["", "Detalle de cada prueba en pruebas/resultados/<suite>.json."]
entorno.RESULTADOS.mkdir(parents=True, exist_ok=True)
(entorno.RESULTADOS / "RESUMEN.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
print("\n" + "\n".join(lineas))
sys.exit(1 if fallo else 0)
