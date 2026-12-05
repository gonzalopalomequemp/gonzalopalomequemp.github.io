#!/usr/bin/env python3
"""Imágenes livianas y responsive para todo el sitio (último paso de generar_sitio.py).

Para cada <img> de una imagen JPG o PNG propia que todavía no lo tenga:
  1. crea versiones WebP en varios anchos dentro de img/opt/ (solo la primera vez, o si
     la imagen original cambió: las siguientes ejecuciones son instantáneas);
  2. la envuelve en <picture> con <source type="image/webp" srcset="…">, para que cada
     navegador baje el tamaño que necesita (los que no leen WebP siguen usando el JPG);
  3. le agrega width y height si le faltan (evita saltos de contenido).

No cambia cómo se ven las imágenes: el JPG original sigue siendo el de respaldo.
No toca el juego (xunniverse/). Si querés que una imagen quede como está, poné data-sin-opt.

Uso:  python3 herramientas/optimizar_imagenes.py            (todo el sitio)
      python3 herramientas/optimizar_imagenes.py cuaderno   (solo esa carpeta)
Necesita Pillow para crear las versiones nuevas (pip install pillow). Sin Pillow igual
reescribe las páginas cuyas versiones ya existen y avisa cuáles faltan.
"""
import os
import re
import struct
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import CARPETAS_FUERA_DEL_SITIO  # noqa: E402
OPT = RAIZ / "img" / "opt"
ANCHOS = (320, 640, 1024, 1600)
CALIDAD = 75
EXCLUIR = {"xunniverse", ".git", "node_modules", "herramientas", "img", "fuentes", "cuaderno-vista-previa"} | CARPETAS_FUERA_DEL_SITIO
RE_PICTURE = re.compile(r"<picture\b.*?</picture>", re.S | re.I)
RE_IMG = re.compile(r"<img\b[^>]*>", re.I)

try:
    from PIL import Image
except ImportError:  # sin Pillow: no se crean versiones nuevas
    Image = None


def attr(tag, nombre):
    m = re.search(rf'\s{nombre}="([^"]*)"', tag)
    return m.group(1) if m else None


def medidas(ruta):
    with open(ruta, "rb") as f:
        datos = f.read()
    if datos[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", datos[16:24])
    i = 2
    while i < len(datos):
        if datos[i] != 0xFF:
            i += 1
            continue
        marca = datos[i + 1]
        if marca in (0xC0, 0xC1, 0xC2):
            alto, ancho = struct.unpack(">HH", datos[i + 5:i + 9])
            return ancho, alto
        i += 2 + struct.unpack(">H", datos[i + 2:i + 4])[0]
    return None, None


faltan = []


def variantes(origen):
    """Devuelve [(ruta_webp, ancho)] para una imagen original (ruta absoluta)."""
    ancho, alto = medidas(origen)
    if not ancho:
        return []
    rel = origen.relative_to(RAIZ).with_suffix("")
    # cada ancho menor al original (salvo los muy parecidos a él) y el original, con un tope de 1600
    anchos = [w for w in ANCHOS if w < ancho * 0.85] + [min(ancho, ANCHOS[-1])]
    out = []
    for w in sorted(set(anchos)):
        destino = OPT / f"{rel.as_posix()}-{w}.webp"
        if not destino.exists() or destino.stat().st_mtime < origen.stat().st_mtime:
            if Image is None:
                faltan.append(destino.relative_to(RAIZ).as_posix())
                continue
            destino.parent.mkdir(parents=True, exist_ok=True)
            with Image.open(origen) as im:
                im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
                if w < ancho:
                    im = im.resize((w, round(alto * w / ancho)), Image.LANCZOS)
                im.save(destino, "WEBP", quality=CALIDAD, method=6)
        out.append((destino, w))
    return out


RE_PROPIO = re.compile(r'<picture data-opt><source type="image/webp" srcset="[^"]*" sizes="[^"]*">(<img\b[^>]*>)</picture>')
RE_VIEJO = re.compile(r'<picture><source type="image/webp" srcset="[^"]*img/opt/[^"]*" sizes="[^"]*">(<img\b[^>]*>)</picture>')


def procesar(pagina):
    html = pagina.read_text(encoding="utf-8")
    original = html
    # los <picture> que armó este script se desarman y se vuelven a armar con las versiones actuales
    html = RE_VIEJO.sub(r"\1", RE_PROPIO.sub(r"\1", html))
    dir_pag = pagina.parent
    zonas = [m.span() for m in RE_PICTURE.finditer(html)]
    dentro = lambda i: any(a <= i < b for a, b in zonas)  # noqa: E731
    cambios = 0

    def reemplazo(m):
        nonlocal cambios
        tag = m.group(0)
        if dentro(m.start()) or "data-sin-opt" in tag or "srcset=" in tag:
            return tag
        src = attr(tag, "src")
        if not src or src.startswith(("http:", "https:", "data:", "//")) or not re.search(r"\.(jpe?g|png)(\?|$)", src, re.I):
            return tag
        origen = (dir_pag / src.split("?")[0]).resolve()
        if not origen.is_file():
            return tag
        nuevo = tag
        if not (attr(tag, "width") and attr(tag, "height")):
            an, al = medidas(origen)
            if an:
                nuevo = re.sub(r"\s(width|height)=\"[^\"]*\"", "", nuevo)
                nuevo = nuevo.replace("<img", f'<img width="{an}" height="{al}"', 1)
        if "decoding=" not in nuevo:
            nuevo = nuevo.replace("<img", '<img decoding="async"', 1)
        vs = variantes(origen)
        if not vs:
            cambios += nuevo != tag
            return nuevo
        srcset = ", ".join(f"{os.path.relpath(r, dir_pag).replace(os.sep, '/')} {w}w" for r, w in vs)
        sizes = attr(tag, "sizes")
        if not sizes:
            perezosa = attr(tag, "loading") == "lazy"
            sizes = ("auto, " if perezosa else "") + "(max-width: 700px) 100vw, 50vw"
        cambios += 1
        return f'<picture data-opt><source type="image/webp" srcset="{srcset}" sizes="{sizes}">{nuevo}</picture>'

    nuevo = RE_IMG.sub(reemplazo, html)
    if nuevo != original:
        pagina.write_text(nuevo, encoding="utf-8")
    return cambios


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv:
        paginas = [p for a in argv for p in (RAIZ / a).rglob("*.html")]
    else:
        paginas = [RAIZ / "index.html"] + [p for p in RAIZ.rglob("*.html")
                                           if p.relative_to(RAIZ).parts[0] not in EXCLUIR and p != RAIZ / "index.html"]
    if not argv:
        # el catálogo de cartas de /universo/cartas/ las muestra desde JavaScript: se preparan todas
        for carta in sorted((RAIZ / "xunniverse" / "img").glob("ORG-*.jpg")):
            variantes(carta)
    total = sum(procesar(p) for p in paginas)
    print(f"imágenes optimizadas: {total} etiquetas actualizadas en {len(paginas)} páginas")
    if faltan:
        print(f"  aviso: faltan {len(faltan)} versiones WebP porque no está instalado Pillow (pip install pillow)")


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
