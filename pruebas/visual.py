#!/usr/bin/env python3
"""Regresión visual: compara capturas actuales con referencias aprobadas.

Existe para que no vuelva a pasar lo de DESIGN-001: un cambio que borró estilos de
secciones enteras sin que ninguna prueba lo notara.

    python3 pruebas/visual.py                      compara todo contra pruebas/referencias/visual/
    python3 pruebas/visual.py portada-completa-390 solo los casos nombrados
    python3 pruebas/visual.py --candidatas         además guarda las capturas distintas o nuevas en
                                                   pruebas/referencias/visual/candidatas/ (NO las aprueba)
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

# nombre: (ancho, alto, página completa, preparación, ruta, elemento a capturar, zona que puede cambiar)
#   zona: si la página completa difiere, se delimita la diferencia (¿queda dentro de ese elemento?)
CASOS = {
    # La zona que puede cambiar respecto de las referencias (tomadas de 4f69b45): Obra (2D) y En desarrollo (2E), contiguas
    "portada-completa-1440": (1440, 900, True, None, "", None, "#obra, #desarrollo"),
    "portada-completa-390": (390, 844, True, None, "", None, "#obra, #desarrollo"),
    "primera-pantalla-1440": (1440, 900, False, None, "", None, None),
    "primera-pantalla-390": (390, 844, False, None, "", None, None),
    "menu-escritorio-1440": (1440, 900, False, "menu-escritorio", "", None, None),
    "menu-movil-390": (390, 844, False, "menu-movil", "", None, None),
    # Fase 2D: filmoteca
    "catalogo-obra-1440": (1440, 900, False, None, "", "#obra", None),
    "catalogo-obra-390": (390, 844, False, None, "", "#obra", None),
    "ficha-hojeos-1440": (1440, 900, True, None, "obra/hojeos/", None, None),
    "ficha-hojeos-390": (390, 844, True, None, "obra/hojeos/", None, None),
    "ficha-pulseada-1440": (1440, 900, True, None, "obra/pulseada/", None, None),
    "ficha-pulseada-390": (390, 844, True, None, "obra/pulseada/", None, None),
    "galeria-abierta-1440": (1440, 900, False, "galeria", "obra/hojeos/", None, None),
    "galeria-abierta-390": (390, 844, False, "galeria", "obra/hojeos/", None, None),
    # Fase 2E: proyectos en desarrollo
    "catalogo-proyectos-1440": (1440, 900, False, None, "", "#desarrollo", None),
    "catalogo-proyectos-390": (390, 844, False, None, "", "#desarrollo", None),
    "proyectos-filtro-1440": (1440, 900, False, "filtro-novela", "", "#desarrollo", None),
    "proyectos-filtro-390": (390, 844, False, "filtro-novela", "", "#desarrollo", None),
    "ficha-proyecto-pienso-1440": (1440, 900, True, None, "proyectos/pienso-en-ti/", None, None),
    "ficha-proyecto-pienso-390": (390, 844, True, None, "proyectos/pienso-en-ti/", None, None),
    "ficha-proyecto-xunniverse-390": (390, 844, True, None, "proyectos/xunniverse/", None, None),
}
CANDIDATAS = REF / "candidatas"   # capturas propuestas, todavía NO aprobadas por el autor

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
    """Captura el caso; devuelve el rango vertical (arriba, abajo) de la zona que puede cambiar, si la hay."""
    w, h, completa, prep, ruta, elemento, zona = CASOS[caso]
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, reduced_motion="reduce")
    pg = ctx.new_page()
    pg.clock.install(time=RELOJ)
    pg.clock.resume()
    pg.goto(entorno.base() + ruta, wait_until="networkidle")
    pg.evaluate(PREPARAR)
    if prep == "menu-escritorio":
        pg.click('button.nav-boton[aria-controls="sub-obra"]')
    elif prep == "menu-movil":
        pg.click("#boton-menu")
    elif prep == "galeria":  # primer fotograma de la galería, en el visor
        pg.click(".galeria:not(.galeria-afiche) button")
        pg.wait_for_function("document.getElementById('visor-img').complete && document.getElementById('visor-img').naturalWidth > 0")
    elif prep == "filtro-novela":  # filtro activo en el catálogo de proyectos
        pg.click('#proy-filtros button[data-filtro="novela"]')
    pg.wait_for_timeout(350)
    rango = None
    if zona:
        # una o varias secciones contiguas (selector con comas): de la parte de arriba de la primera al final de la última
        rango = pg.evaluate(f"(() => {{ const rs = [...document.querySelectorAll('{zona}')].map(x => x.getBoundingClientRect()); "
                            f"return [Math.round(Math.min(...rs.map(r => r.top)) + scrollY), Math.round(Math.max(...rs.map(r => r.bottom)) + scrollY)]; }})()")
    if elemento:
        pg.locator(elemento).screenshot(path=str(destino), animations="disabled", caret="hide")
    elif completa:
        pagina_completa(pg, destino)
    else:
        pg.screenshot(path=str(destino), animations="disabled", caret="hide")
    ctx.close()
    return rango


TRAMO = 8000  # Chromium no dibuja más de 16 384 px de alto en una sola captura: se captura en tramos y se unen


def pagina_completa(pg, destino):
    """Página completa sin el límite de 16 384 px (por encima de eso Chromium deja la imagen en blanco)."""
    from PIL import Image
    ancho = pg.evaluate("document.documentElement.clientWidth")
    alto = pg.evaluate("document.documentElement.scrollHeight")
    if alto <= TRAMO:
        pg.screenshot(path=str(destino), full_page=True, animations="disabled", caret="hide")
        return
    final = Image.new("RGB", (ancho, alto))
    tmp = destino.with_suffix(".tramo.png")
    for y in range(0, alto, TRAMO):
        h = min(TRAMO, alto - y)
        pg.screenshot(path=str(tmp), full_page=True, clip={"x": 0, "y": y, "width": ancho, "height": h},
                      animations="disabled", caret="hide")
        with Image.open(tmp) as t:
            final.paste(t.convert("RGB"), (0, y))
    tmp.unlink(missing_ok=True)
    final.save(destino)


def delimitar(ref, actual, rango):
    """Con la zona [arriba, abajo] de la captura actual: ¿todo lo que está fuera de la zona sigue igual?
    Compara lo de arriba (alineado al principio) y lo de abajo (alineado al final, por si la zona cambió de alto)."""
    from PIL import Image, ImageChops
    a, b = Image.open(ref).convert("RGB"), Image.open(actual).convert("RGB")
    arriba, abajo = rango
    resto = b.size[1] - abajo                      # alto de lo que hay debajo de la zona
    def igual(x, y, tolerante=False):
        if tolerante:
            # Lo que quedó debajo de la zona se corre a veces una fracción de píxel y cambia el suavizado de
            # todos los bordes: se compara a un cuarto de resolución, donde eso desaparece pero un cambio
            # real de diseño (otro color, otro tamaño, otra posición) sigue viéndose.
            x = x.resize((max(1, x.size[0] // 4), max(1, x.size[1] // 4)), Image.BOX)
            y = y.resize(x.size, Image.BOX)
        d = ImageChops.difference(x, y).convert("L").point(lambda v: 255 if v > UMBRAL_PIXEL else 0)
        return d.histogram()[255] <= UMBRAL_PROPORCION * x.size[0] * x.size[1]
    sup = igual(a.crop((0, 0, a.size[0], arriba)), b.crop((0, 0, b.size[0], arriba)))
    # Lo de abajo queda corrido: el nuevo alto de la zona no siempre es entero y cada bloque redondea su posición
    # a un píxel distinto. Se compara en franjas de 40 px, cada una con su mejor desplazamiento (±3 px), y se
    # tolera hasta un 0,5 % de píxeles distintos por el suavizado de bordes. Un cambio real de diseño (otro color,
    # tamaño o posición) supera eso con holgura.
    def franjas_iguales():
        if resto > a.size[1]:
            return False, 0.0
        y_ref0 = a.size[1] - resto
        distintos = total = 0
        for y in range(0, resto - 4, 40):
            alto = min(40, resto - 4 - y)
            yb = b.crop((0, abajo + y, b.size[0], abajo + y + alto)).convert("L")
            mejor = None
            for dy in (0, 1, -1, 2, -2, 3, -3):
                ya0 = y_ref0 + y + dy
                if ya0 < 0 or ya0 + alto > a.size[1]:
                    continue
                ya = a.crop((0, ya0, a.size[0], ya0 + alto)).convert("L")
                n = ImageChops.difference(ya, yb).point(lambda v: 255 if v > UMBRAL_PIXEL else 0).histogram()[255]
                mejor = n if mejor is None else min(mejor, n)
                if n == 0:
                    break
            distintos += mejor if mejor is not None else alto * b.size[0]
            total += alto * b.size[0]
        return distintos <= 0.005 * total, distintos / max(total, 1)
    inf, prop_inf = franjas_iguales()
    return sup and inf, (f"fuera de la zona: arriba (0–{arriba} px) {'igual' if sup else 'DISTINTO'}, "
                         f"abajo ({resto} px) {'igual' if inf else 'DISTINTO'} ({prop_inf:.2%} de píxeles distintos tras alinear por franjas); la zona mide {abajo - arriba} px "
                         f"(en la referencia, {a.size[1] - arriba - resto} px)")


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
    crear, aprobar, candidatas = "--crear" in sys.argv, "--aprobar" in sys.argv, "--candidatas" in sys.argv
    casos = args or list(CASOS)
    desconocidos = [c for c in casos if c not in CASOS]
    if desconocidos:
        print("casos desconocidos:", ", ".join(desconocidos), "— disponibles:", ", ".join(CASOS))
        return 2
    if aprobar and not args:
        print("--aprobar necesita los nombres de los casos aprobados (no se aprueba todo de una vez)")
        return 2
    r = entorno.Resultado("visual")
    for d in (REF, CANDIDATAS, SALIDA):
        d.mkdir(parents=True, exist_ok=True)
    try:
        import PIL  # noqa: F401
    except ImportError:
        r.aviso("regresión visual", "falta Pillow (pip install pillow)")
        return r.fin()
    with entorno.playwright()() as p:
        b = p.chromium.launch()
        for caso in casos:
            ref, cand = REF / f"{caso}.png", CANDIDATAS / f"{caso}.png"
            actual, dif = SALIDA / f"{caso}-actual.png", SALIDA / f"{caso}-dif.png"
            dif.unlink(missing_ok=True)
            rango = capturar(b, caso, actual)
            if aprobar:
                ref.write_bytes(actual.read_bytes())
                cand.unlink(missing_ok=True)
                r.ok(f"{caso}: referencia aprobada (reemplazada por la captura actual)", True)
                continue
            if not ref.exists():
                if crear or candidatas:
                    cand.write_bytes(actual.read_bytes())
                    r.aviso(f"{caso}: sin referencia aprobada", f"captura candidata en {cand.relative_to(AQUI.parent)}; aprobala con --aprobar {caso}")
                else:
                    r.aviso(f"{caso}: sin referencia aprobada", "ejecutá con --candidatas y revisá la imagen antes de aprobarla")
                continue
            igual, detalle = comparar(ref, actual, dif)
            if not igual and rango:
                acotada, donde = delimitar(ref, actual, rango)
                detalle += f"; {donde}" + (" → la diferencia queda dentro de la zona prevista" if acotada else "")
            if not igual and candidatas:
                cand.write_bytes(actual.read_bytes())
                detalle += f"; candidata guardada en {cand.relative_to(AQUI.parent)}"
            r.ok(f"{caso}: igual a la referencia", igual, f"{detalle}; ver {dif.relative_to(AQUI.parent)}")
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
