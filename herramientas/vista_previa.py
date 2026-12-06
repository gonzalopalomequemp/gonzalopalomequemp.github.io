#!/usr/bin/env python3
"""Vista previa del sitio sin tocar la página publicada.

1) Servir la carpeta en tu computadora (lo más simple):
       python3 herramientas/vista_previa.py
   Abre http://localhost:8000/ en el navegador. Ctrl+C para cortar.

       python3 herramientas/vista_previa.py --red
   Además la deja visible para otros dispositivos de la MISMA red wifi (por ejemplo tu celular),
   en la dirección que se muestra (http://192.168.x.x:8000/). Sirve también para probar el
   multijugador de Xunniverse entre la computadora y el celular. Cortala cuando termines.

2) Preparar una copia para publicar como vista previa en OTRO repositorio de GitHub Pages
   (por ejemplo gonzalopalomequemp/vista-previa → https://gonzalopalomequemp.github.io/vista-previa/):
       python3 herramientas/vista_previa.py --exportar ../vista-previa
   Copia solo lo publicable y marca TODAS las páginas con noindex (los buscadores no la indexan
   ni compite con la página real): robots.txt bloquea todo y no hay sitemap. No cambia este repositorio
   ni la configuración de GitHub Pages de la página real.
"""
import argparse
import functools
import http.server
import re
import shutil
import socket
import socketserver
import sys
import webbrowser
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
NO_PUBLICAR = {".git", ".github", "herramientas", "pruebas", "contenido", "node_modules", "cuaderno-vista-previa",
               "ediciones-manuales-respaldo", "__pycache__", "README.md", ".gitignore"}
NOINDEX = '<meta name="robots" content="noindex, nofollow">'


def ips_locales():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


def servir(puerto, red):
    manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(RAIZ))
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    host = "0.0.0.0" if red else "127.0.0.1"
    with socketserver.ThreadingTCPServer((host, puerto), manejador) as srv:
        url = f"http://localhost:{puerto}/"
        print(f"Vista previa en {url}")
        if red:
            for ip in ips_locales():
                print(f"Desde otro dispositivo de la misma red: http://{ip}:{puerto}/")
            print("Ojo: mientras esté abierta, cualquiera en tu red wifi puede verla.")
        print("Ctrl+C para cortar.")
        try:
            webbrowser.open(url)
        except Exception:  # noqa: BLE001
            pass
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print("\nVista previa cerrada.")


def exportar(destino):
    destino = destino.resolve()
    if destino == RAIZ or RAIZ in destino.parents:
        sys.exit("El destino tiene que estar FUERA de este repositorio (por ejemplo ../vista-previa).")
    if destino.exists() and any(p.name != ".git" for p in destino.iterdir()):
        for p in destino.iterdir():
            if p.name == ".git":
                continue
            shutil.rmtree(p) if p.is_dir() else p.unlink()
    destino.mkdir(parents=True, exist_ok=True)
    for p in RAIZ.iterdir():
        if p.name in NO_PUBLICAR:
            continue
        if p.is_dir():
            shutil.copytree(p, destino / p.name, ignore=shutil.ignore_patterns(*NO_PUBLICAR))
        else:
            shutil.copy2(p, destino / p.name)
    n = 0
    for h in destino.rglob("*.html"):
        t = h.read_text(encoding="utf-8")
        t = re.sub(r'<meta name="robots" content="[^"]*">\s*', "", t)
        t = re.sub(r"(<head[^>]*>)", r"\1\n" + NOINDEX, t, count=1, flags=re.I)
        h.write_text(t, encoding="utf-8")
        n += 1
    (destino / "robots.txt").write_text("# Vista previa: no indexar\nUser-agent: *\nDisallow: /\n", encoding="utf-8")
    (destino / "sitemap.xml").unlink(missing_ok=True)
    (destino / ".nojekyll").touch()
    print(f"Copia de vista previa en {destino}: {n} páginas con noindex, robots.txt bloqueado, sin sitemap.")
    print("Subila al repositorio de vista previa (commit y push). No la subas a este repositorio.")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Vista previa del sitio sin tocar la página publicada.")
    a.add_argument("--puerto", type=int, default=8000)
    a.add_argument("--red", action="store_true", help="visible para otros dispositivos de la misma red wifi")
    a.add_argument("--exportar", type=Path, help="carpeta (fuera del repositorio) donde preparar una copia para publicar como vista previa")
    args = a.parse_args()
    exportar(args.exportar) if args.exportar else servir(args.puerto, args.red)
