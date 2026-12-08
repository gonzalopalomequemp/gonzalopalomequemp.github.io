#!/usr/bin/env python3
"""Guía del sistema visual (docs/design-system/) y css/sistema.css.

- sistema.css es aditivo: cargado sobre una página que no lo usa (/sobre-mi/) no cambia ni un píxel.
- La guía, a 320, 390, 768, 1024 y 1440 px: sin violaciones WCAG 2.2 AA (axe), sin desborde, sin errores de JS.
- Teclado y estados: foco visible en todos los controles, ventana emergente (Escape devuelve el foco),
  filtros, buscador, error de formulario vinculado y «reducir movimiento».

    python3 pruebas/guia_sistema.py
"""
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import entorno  # noqa: E402
import visual  # noqa: E402

FOCO_JS = """() => { const malos = [];
  const els = [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea')].filter(e => e.getClientRects().length && !e.closest('dialog'));
  for (const e of els) { e.focus({ focusVisible: true }); const s = getComputedStyle(e), pa = e.closest('.sv-tarjeta,.sv-obra'), sp = pa ? getComputedStyle(pa) : null;
    const vis = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || (sp && sp.outlineStyle !== 'none' && parseFloat(sp.outlineWidth) >= 2);
    if (!vis) malos.push(e.outerHTML.slice(0, 70)); }
  return malos; }"""


def main():
    r = entorno.Resultado("guia_sistema")
    axe = entorno.axe_js()
    base = entorno.base()
    guia = base + "docs/design-system/"
    with entorno.playwright()() as p:
        b = p.chromium.launch()
        # sistema.css es aditivo: una página que todavía no lo carga se ve igual con y sin la hoja
        visual.SALIDA.mkdir(parents=True, exist_ok=True)
        capturas = []
        for con_sistema in (False, True):
            ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, reduced_motion="reduce")
            pg = ctx.new_page()
            pg.clock.install(time=visual.RELOJ)
            pg.clock.resume()
            pg.goto(base + "sobre-mi/", wait_until="networkidle")
            if con_sistema:
                pg.add_style_tag(url=base + "css/sistema.css")
            pg.evaluate(visual.PREPARAR)
            destino = visual.SALIDA / f"aditivo-{'con' if con_sistema else 'sin'}-sistema.png"
            visual.pagina_completa(pg, destino)
            capturas.append(destino)
            ctx.close()
        igual, det = visual.comparar(capturas[0], capturas[1], visual.SALIDA / "aditivo-dif.png")
        r.ok("sistema.css es aditivo: /sobre-mi/ se ve igual con y sin la hoja", igual, det)
        for w in (320, 390, 768, 1024, 1440):
            pg = b.new_page(viewport={"width": w, "height": 900})
            errores = []
            pg.on("pageerror", lambda ex: errores.append(str(ex)))
            pg.goto(guia, wait_until="networkidle")
            if axe:
                pg.add_script_tag(content=axe)
                v = pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length))")
                r.ok(f"guía {w}: sin violaciones WCAG 2.2 AA (axe)", not v, str(v))
            r.ok(f"guía {w}: sin desborde horizontal", pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"))
            if w == 1440:
                malos = pg.evaluate(FOCO_JS)
                r.ok("guía: todos los controles muestran foco visible (≥ 2 px)", not malos, str(malos[:4]))
                pg.focus("#abrir-dialogo"); pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
                abierto = pg.evaluate("document.getElementById('dialogo').open && document.getElementById('dialogo').contains(document.activeElement)")
                pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
                r.ok("guía: la ventana emergente abre con teclado, toma el foco, cierra con Escape y lo devuelve",
                     abierto and pg.evaluate("!document.getElementById('dialogo').open && document.activeElement.id==='abrir-dialogo'"))
                pg.click(".sv-filtros .sv-filtro >> nth=1")
                r.ok("guía: filtros con un solo aria-pressed=true por grupo",
                     pg.evaluate("[...document.querySelectorAll('.sv-filtros .sv-filtro')].filter(b=>b.getAttribute('aria-pressed')==='true').length===1"))
                pg.fill("#d-buscar", "cine")
                vis = pg.is_visible(".sv-buscador-limpiar")
                pg.click(".sv-buscador-limpiar")
                r.ok("guía: el buscador muestra «borrar» con texto, lo limpia y devuelve el foco",
                     vis and pg.input_value("#d-buscar") == "" and pg.evaluate("document.activeElement.id") == "d-buscar")
                r.ok("guía: el error del formulario está vinculado al campo",
                     pg.evaluate("document.getElementById('d-correo').getAttribute('aria-describedby')==='d-correo-error'"))
            r.ok(f"guía {w}: sin errores de JavaScript", not errores, "; ".join(errores))
            pg.close()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg = ctx.new_page()
        pg.goto(guia, wait_until="networkidle")
        r.ok("guía: con «reducir movimiento» se detienen la barra de carga y el giro de «ocupado»",
             pg.evaluate("getComputedStyle(document.querySelector('.sv-carga-barra'),'::after').animationName==='none' && "
                         "getComputedStyle(document.querySelector('[aria-busy=true]'),'::before').animationName==='none'"))
        ctx.close()
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
