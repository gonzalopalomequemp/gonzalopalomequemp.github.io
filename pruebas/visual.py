#!/usr/bin/env python3
"""Regresión visual: compara capturas actuales con referencias aprobadas.

Existe para que no vuelva a pasar lo de DESIGN-001: un cambio que borró estilos de
secciones enteras sin que ninguna prueba lo notara.

    python3 pruebas/visual.py                      compara todo contra pruebas/referencias/visual/
    python3 pruebas/visual.py portada-completa-390 solo los casos nombrados
    python3 pruebas/visual.py --crear              crea SOLO las referencias que todavía no existen
    python3 pruebas/visual.py --aprobar CASO …     reemplaza esas referencias por la captura actual
                                                   (únicamente después de que el autor aprobó el cambio)

Las referencias NUNCA se actualizan solas: si hay diferencias, la prueba falla y deja en
pruebas/resultados/visual/ la captura actual (<caso>-actual.png) y un mapa de diferencias
(<caso>-dif.png: en rojo, los píxeles distintos). Hay que revisarlas y, si el cambio fue
intencional y aprobado, ejecutar --aprobar con los casos correspondientes.

Condiciones fijas para que las capturas sean reproducibles: Chromium sin barras de
desplazamiento, escala 1, «reducir movimiento» (sin animaciones de entrada ni máquina de
escribir), fuentes del propio sitio ya cargadas, imágenes diferidas cargadas y reloj fijo.
Las referencias dependen del motor: se generaron con el Chromium de Playwright de pruebas/.
"""
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import entorno  # noqa: E402

REF = AQUI / "referencias" / "visual"
SALIDA = entorno.RESULTADOS / "visual"
UMBRAL_PIXEL = 40        # diferencia máxima por canal (0–255) que se considera ruido de suavizado
UMBRAL_PROPORCION = 0.001  # hasta 0,1 % de píxeles distintos se tolera; más que eso es una regresión
RELOJ = "2026-12-08T12:00:00-03:00"

# nombre: (ancho, alto, página completa, preparación)
CASOS = {
    "portada-completa-1440": (1440, 900, True, None),
    "portada-completa-390": (390, 844, True, None),
    "primera-pantalla-1440": (1440, 900, False, None),
    "primera-pantalla-390": (390, 844, False, None),
    "menu-escritorio-1440": (1440, 900, False, "menu-escritorio"),
    "menu-movil-390": (390, 844, False, "menu-movil"),
}

PREPARAR = """async () => {
  await document.fonts.ready;
  const h = () => document.documentElement.scrollHeight;
  for (let y = 0; y < h(); y += innerHeight / 2) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); }
  // imágenes visibles que todavía cargan (las ocultas, como los fotogramas no activos de la filmoteca, no se esperan)
  const pend = [...document.images].filter(i => !i.complete && i.getClientRects().length);
  await Promise.race([Promise.all(pend.map(i => new Promise(r => { i.onload = i.onerror = r; }))), new Promise(r => setTimeout(r, 5000))]);
  scrollTo(0, 0);
  await new Promise(r => setTimeout(r, 300));
}"""


def capturar(b, caso, destino):
    w, h, completa, prep = CASOS[caso]
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, reduced_motion="reduce")
    pg = ctx.new_page()
    pg.clock.install(time=RELOJ)
    pg.clock.resume()
    pg.goto(entorno.base(), wait_until="networkidle")
    pg.evaluate(PREPARAR)
    if prep == "menu-escritorio":
        pg.click('button.nav-boton[aria-controls="sub-obra"]')
    elif prep == "menu-movil":
        pg.click("#boton-menu")
    pg.wait_for_timeout(350)
    pg.screenshot(path=str(destino), full_page=completa, animations="disabled", caret="hide")
    ctx.close()


def comparar(ref, actual, dif):
    from PIL import Image, ImageChops
    a, b = Image.open(ref).convert("RGB"), Image.open(actual).convert("RGB")
    nota = ""
    if a.size != b.size:  # se compara la parte común y se informa el cambio de tamaño (ya es una falla)
        nota = f"cambió el tamaño: referencia {a.size[0]}×{a.size[1]}, actual {b.size[0]}×{b.size[1]}; "
        w, h = min(a.size[0], b.size[0]), min(a.size[1], b.size[1])
        a, b = a.crop((0, 0, w, h)), b.crop((0, 0, w, h))
    d = ImageChops.difference(a, b)
    r, g, bl = d.split()
    mascara = ImageChops.lighter(ImageChops.lighter(r, g), bl).point(lambda v: 255 if v > UMBRAL_PIXEL else 0)
    distintos = mascara.histogram()[255]
    prop = distintos / (a.size[0] * a.size[1])
    if distintos:
        fondo = b.point(lambda v: v // 3)
        fondo.paste((255, 40, 40), mask=mascara)
        fondo.save(dif)
    return not nota and prop <= UMBRAL_PROPORCION, f"{nota}{distintos} píxeles distintos ({prop:.3%})"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    crear, aprobar = "--crear" in sys.argv, "--aprobar" in sys.argv
    casos = args or list(CASOS)
    desconocidos = [c for c in casos if c not in CASOS]
    if desconocidos:
        print("casos desconocidos:", ", ".join(desconocidos), "— disponibles:", ", ".join(CASOS))
        return 2
    if aprobar and not args:
        print("--aprobar necesita los nombres de los casos aprobados (no se aprueba todo de una vez)")
        return 2
    r = entorno.Resultado("visual")
    REF.mkdir(parents=True, exist_ok=True)
    SALIDA.mkdir(parents=True, exist_ok=True)
    try:
        import PIL  # noqa: F401
    except ImportError:
        r.aviso("regresión visual", "falta Pillow (pip install pillow)")
        return r.fin()
    with entorno.playwright()() as p:
        b = p.chromium.launch()
        for caso in casos:
            ref, actual, dif = REF / f"{caso}.png", SALIDA / f"{caso}-actual.png", SALIDA / f"{caso}-dif.png"
            dif.unlink(missing_ok=True)
            capturar(b, caso, actual)
            if aprobar:
                ref.write_bytes(actual.read_bytes())
                r.ok(f"{caso}: referencia reemplazada por la captura actual (aprobada)", True)
            elif not ref.exists():
                if crear:
                    ref.write_bytes(actual.read_bytes())
                    r.ok(f"{caso}: referencia creada (pendiente de aprobación del autor)", True)
                else:
                    r.aviso(f"{caso}: sin referencia aprobada", "ejecutá con --crear y revisá la imagen antes de aprobarla")
            else:
                igual, detalle = comparar(ref, actual, dif)
                r.ok(f"{caso}: igual a la referencia", igual, f"{detalle}; ver {dif.relative_to(AQUI.parent)}")
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
