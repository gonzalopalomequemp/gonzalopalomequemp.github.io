"""Utilidades comunes de las pruebas: servidor local, axe-core, registro de resultados.

Las pruebas sirven el sitio desde la raíz del repositorio con un servidor HTTP propio
(en un puerto libre), igual que `python3 -m http.server`. Para probar otra dirección
(por ejemplo una vista previa publicada) definí la variable PRUEBAS_URL:
    PRUEBAS_URL=https://usuario.github.io/vista-previa/ python3 pruebas/funcionales.py
"""
import functools
import http.server
import json
import os
import socketserver
import sys
import threading
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PRUEBAS = RAIZ / "pruebas"
RESULTADOS = PRUEBAS / "resultados"
AXE = PRUEBAS / "node_modules" / "axe-core" / "axe.min.js"
SITIO = "https://gonzalopalomequemp.github.io"
FUERA = {".git", "node_modules", "pruebas", "cuaderno-vista-previa", "ediciones-manuales-respaldo", "herramientas", "docs"}  # docs: guía interna (se prueba aparte)

_base = None


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def base():
    """URL base del sitio a probar (termina en /). Arranca el servidor local la primera vez."""
    global _base
    if _base:
        return _base
    if os.environ.get("PRUEBAS_URL"):
        _base = os.environ["PRUEBAS_URL"].rstrip("/") + "/"
        return _base
    manejador = functools.partial(_Silencioso, directory=str(RAIZ))
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), manejador)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    _base = f"http://127.0.0.1:{srv.server_address[1]}/"
    return _base


def axe_js():
    """Código de axe-core, o None si no está instalado (las comprobaciones de axe se saltean)."""
    return AXE.read_text(encoding="utf-8") if AXE.exists() else None


def playwright():
    try:
        from playwright.sync_api import sync_playwright
        return sync_playwright
    except ImportError:
        print("Falta Playwright: pip install -r pruebas/requirements.txt && python3 -m playwright install chromium")
        sys.exit(2)


class Resultado:
    """Junta comprobaciones con nombre, las muestra y guarda pruebas/resultados/<suite>.json."""

    ESTADOS = ("OK", "FALLA", "NO VERIFICADO", "OBSERVACIÓN")

    def __init__(self, suite):
        self.suite = suite
        self.items = []
        self.datos = {}
        print(f"\n=== {suite}")

    def ok(self, nombre, cond, detalle=""):
        cond = bool(cond)
        self.items.append({"prueba": nombre, "estado": "OK" if cond else "FALLA", "detalle": "" if cond else detalle})
        print(f"  {'✔' if cond else '✘'} {nombre}" + (f" — {detalle}" if detalle and not cond else ""))
        return cond

    def aviso(self, nombre, detalle=""):
        """Algo que no se pudo verificar (sin red, sin herramienta…): no cuenta como falla."""
        self.items.append({"prueba": nombre, "estado": "NO VERIFICADO", "detalle": detalle})
        print(f"  · {nombre} — NO VERIFICADO: {detalle}")

    def observacion(self, nombre, detalle=""):
        """Algo mejorable o una limitación conocida: no es una falla."""
        self.items.append({"prueba": nombre, "estado": "OBSERVACIÓN", "detalle": detalle})
        print(f"  ~ {nombre} — {detalle}")

    def fin(self):
        RESULTADOS.mkdir(parents=True, exist_ok=True)
        totales = {e: sum(1 for i in self.items if i["estado"] == e) for e in self.ESTADOS}
        salida = {"suite": self.suite, "fecha": datetime.now().isoformat(timespec="seconds"), "base": _base,
                  "totales": totales, "pruebas": self.items, "datos": self.datos}
        (RESULTADOS / f"{self.suite}.json").write_text(json.dumps(salida, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
        print(f"  → {totales['OK']} OK, {totales['FALLA']} fallas, {totales['NO VERIFICADO']} sin verificar, {totales['OBSERVACIÓN']} observaciones")
        return 1 if totales["FALLA"] else 0


def paginas_html(incluir_xunniverse=False):
    """Todas las páginas index.html publicables (relativas a la raíz)."""
    fuera = set(FUERA) if incluir_xunniverse else FUERA | {"xunniverse"}
    return sorted(p.relative_to(RAIZ).as_posix() for p in RAIZ.rglob("index.html") if not (set(p.relative_to(RAIZ).parts) & fuera))
