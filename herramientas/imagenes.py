"""Versiones responsive de los fotogramas, compartidas por la filmoteca de la portada y la obra.

versiones("img/hojeos-3.jpg", "img/obra")  →  [(800, 449, "img/obra/hojeos-3-800"), …]
Crea (si faltan o si el original cambió) WebP y JPG de 800, 1280 y 1920 px de ancho,
SIN ampliar nunca: si el original es más angosto, la mayor es la de su ancho real.
Respeta la proporción original (no recorta ni estira). El JPG original no se toca.
Necesita Pillow para crear versiones; sin Pillow usa las que ya existan.

picture(vers, alt, ancho, alto, sizes, base="", carga="lazy")  →  <picture> con srcset y sizes.
"""
from pathlib import Path

from comun import RAIZ, e

try:
    from PIL import Image
except ImportError:  # sin Pillow: solo se usan las versiones ya creadas
    Image = None

ANCHOS = (800, 1280, 1920)
CALIDAD_WEBP, CALIDAD_JPG = 80, 84


def medidas(src):
    if Image is not None:
        with Image.open(RAIZ / src) as im:
            return im.size
    from comun import medidas_jpg
    return medidas_jpg(src)


def anchos_para(ancho_original, anchos=ANCHOS):
    """800, 1280 y 1920 (u otros), sin superar el ancho real del original (nunca se amplía)."""
    return sorted({min(a, ancho_original) for a in anchos})


def versiones(src, carpeta, anchos=ANCHOS):
    """Crea (si hace falta) las versiones de src en carpeta y devuelve [(ancho, alto, ruta_sin_extensión)].
    `anchos` permite pedir otros tamaños (p. ej. una miniatura de 400 px); siempre sin ampliar."""
    original = RAIZ / src
    if not original.is_file():
        raise SystemExit(f"imágenes: no encuentro {src}")
    base = Path(src).stem  # se respeta el nombre del repositorio (luna-2, no gracias-luna-2)
    destino = RAIZ / carpeta
    lista = []
    if Image is None:
        for p in sorted(destino.glob(f"{base}-*.jpg"), key=lambda q: int(q.stem.rsplit("-", 1)[1])):
            lista.append((int(p.stem.rsplit("-", 1)[1]), None, f"{carpeta}/{p.stem}"))
        if not lista:
            raise SystemExit(f"imágenes: faltan las versiones de {src} y no está instalado Pillow (pip install pillow)")
        return lista
    destino.mkdir(parents=True, exist_ok=True)
    with Image.open(original) as im:
        im = im.convert("RGB")
        W, H = im.size
        for w in anchos_para(W, anchos):
            h = round(H * w / W)
            nombre = f"{base}-{w}"
            jpg, webp = destino / f"{nombre}.jpg", destino / f"{nombre}.webp"
            vieja = lambda p: not p.is_file() or p.stat().st_mtime < original.stat().st_mtime  # noqa: E731
            if vieja(jpg) or vieja(webp):
                chica = im if w == W else im.resize((w, h), Image.LANCZOS)
                chica.save(webp, "WEBP", quality=CALIDAD_WEBP, method=6)
                chica.save(jpg, "JPEG", quality=CALIDAD_JPG, optimize=True, progressive=True)
                print(f"  creadas {carpeta}/{nombre}.webp y .jpg ({w}×{h})")
            lista.append((w, h, f"{carpeta}/{nombre}"))
    return lista


def picture(vers, alt, ancho, alto, sizes, base="", carga="lazy", clase=""):
    """<picture> con WebP y JPG; el src de respaldo es la versión de 1280 (o la mayor)."""
    juego = lambda ext: ", ".join(f"{base}{r}.{ext} {w}w" for w, _, r in vers)  # noqa: E731
    medio = next((r for w, _, r in vers if w >= 1280), vers[-1][2])
    atributos = 'fetchpriority="high" decoding="async"' if carga == "eager" else 'loading="lazy" decoding="async"'
    cl = f' class="{clase}"' if clase else ""
    return (f'<picture><source type="image/webp" srcset="{juego("webp")}" sizes="{sizes}">'
            f'<img{cl} src="{base}{medio}.jpg" srcset="{juego("jpg")}" sizes="{sizes}" width="{ancho}" height="{alto}" '
            f'alt="{e(alt)}" {atributos}></picture>')
