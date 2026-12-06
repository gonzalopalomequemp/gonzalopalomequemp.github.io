"""Pruebas del Laboratorio creativo (generador de ideas, constructor de personajes, organizador de escaletas)
y de los detalles cinematográficos de la portada (numeración de escenas, progreso de lectura, entradas suaves).

    python3 pruebas/laboratorio.py

Usa el localStorage de un navegador de prueba: no toca datos de nadie.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402


def ideas(pg, u, r):
    pg.goto(u + "ideas/", wait_until="networkidle")
    r.ok("ideas: al abrir ya hay una idea armada", bool(pg.input_value("#idea-txt")))
    gen = pg.input_value("#i-genero")
    pg.click("[data-fijar=genero]")
    pg.click("#ideas-form button[type=submit]")
    r.ok("ideas: «Fijar» conserva el ingrediente al generar otra", pg.input_value("#i-genero") == gen)
    idea = pg.input_value("#idea-txt")
    r.ok("ideas: la idea sigue la plantilla «Género. Protagonista quiere…, pero…»", " quiere " in idea and ", pero " in idea, idea)
    pg.click("#idea-guardar")
    pg.fill("#i-protagonista", "una editora de cine")
    pg.click("#idea-guardar")
    pg.click("#idea-guardar")  # repetida: no se guarda dos veces
    r.ok("ideas: guarda ideas y no duplica una repetida", pg.locator("#ideas-lista li").count() == 2, str(pg.locator("#ideas-lista li").count()))
    pg.reload(wait_until="networkidle")
    r.ok("ideas: se conservan al recargar", pg.locator("#ideas-lista li").count() == 2)
    pg.click('#ideas-lista li >> nth=0 >> button:has-text("Eliminar")')
    borrar = pg.locator("#ideas-lista li").count()
    pg.click('#idea-estado button:has-text("Deshacer")')
    r.ok("ideas: eliminar y deshacer", borrar == 1 and pg.locator("#ideas-lista li").count() == 2)
    with pg.expect_download() as d:
        pg.click("[data-exportar=txt]")
    txt = Path(d.value.path()).read_text(encoding="utf-8")
    r.ok("ideas: exporta TXT con las ideas", txt.startswith("MIS IDEAS") and "1." in txt, txt[:60])
    with pg.expect_download() as d:
        pg.click("[data-exportar=json]")
    ruta = d.value.path()
    js = json.loads(Path(ruta).read_text(encoding="utf-8"))
    r.ok("ideas: exporta JSON {herramienta, version, datos}", js.get("herramienta") and js.get("version") == 1 and len(js["datos"]) == 2)
    pg.evaluate("localStorage.clear()")
    pg.reload(wait_until="networkidle")
    pg.set_input_files("[data-importar]", ruta)
    pg.wait_for_timeout(300)
    r.ok("ideas: importa el JSON exportado", pg.locator("#ideas-lista li").count() == 2, pg.inner_text("[data-estado-export]"))


def personajes(pg, u, r):
    pg.goto(u + "personajes/", wait_until="networkidle")
    pg.fill("#p-nombre", "Ana")
    pg.select_option("#p-rol", "Protagonista")
    pg.fill("#p-motivaciones", "Que su padre la vea\nGanar")
    pg.fill("#p-quiebre", "Pierde el trabajo")
    pg.wait_for_timeout(900)
    r.ok("personajes: autoguardado con aviso «Guardado en este dispositivo»", "Guardado en este dispositivo" in pg.inner_text("#pj-estado"))
    pg.click("#pj-nuevo")
    pg.fill("#p-nombre", "Marcos")
    pg.wait_for_timeout(800)
    pg.reload(wait_until="networkidle")
    lista = pg.inner_text("#pj-lista")
    r.ok("personajes: varias fichas, conservadas al recargar", "Ana" in lista and "Marcos" in lista, lista)
    pg.click('#pj-lista button:has-text("Ana")')
    r.ok("personajes: cambiar de ficha recupera sus datos", "Que su padre la vea" in pg.input_value("#p-motivaciones"))
    pg.click("#pj-borrar")
    sin_ana = "Ana" not in pg.inner_text("#pj-lista")
    pg.click("#pj-estado button")
    r.ok("personajes: eliminar y deshacer", sin_ana and "Ana" in pg.inner_text("#pj-lista"))
    with pg.expect_download() as d:
        pg.click("[data-exportar=txt]")
    txt = Path(d.value.path()).read_text(encoding="utf-8")
    r.ok("personajes: exporta TXT con la ficha", "ANA" in txt and "Motivaciones" in txt, txt[:80])


def escaleta(pg, u, r, archivo_malo):
    pg.goto(u + "escaleta/", wait_until="networkidle")
    for lugar, res, dur in (("AAA", "uno", "2"), ("BBB", "dos", "1.5"), ("CCC", "tres", "3")):
        pg.fill("#n-lugar", lugar)
        pg.fill("#n-resumen", res)
        pg.fill("#n-momento", "noche")
        pg.fill("#n-duracion", dur)
        pg.click("#esc-form button[type=submit]")
    r.ok("escaleta: agrega escenas, numera y suma la duración", pg.locator("#esc-lista > li").count() == 3 and "6,5 min" in pg.inner_text("#esc-resumen"),
         pg.inner_text("#esc-resumen"))
    orden = lambda: [next(x for x in ("AAA", "BBB", "CCC") if x in t) for t in pg.locator("#esc-lista > li").all_inner_texts()]  # noqa: E731
    pg.click("#esc-lista > li >> nth=2 >> [data-accion=subir]")
    r.ok("escaleta: «subir» reordena y deja el foco en el botón",
         orden() == ["AAA", "CCC", "BBB"] and pg.evaluate("document.activeElement.dataset.accion") == "subir", str(orden()))
    pg.evaluate("document.getElementById('esc-lista').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(200)
    a = pg.locator("#esc-lista > li").nth(0).bounding_box()
    c = pg.locator("#esc-lista > li").nth(2).bounding_box()
    pg.mouse.move(a["x"] + 40, a["y"] + 20)
    pg.mouse.down()
    pg.mouse.move(c["x"] + 40, c["y"] + c["height"] - 5, steps=15)
    pg.mouse.up()
    pg.wait_for_timeout(300)
    r.ok("escaleta: arrastrar con el mouse reordena (la primera pasa al final)", orden()[-1] == "AAA", str(orden()))
    r.observacion("escaleta: arrastre táctil", "no existe; en pantallas táctiles se reordena con las flechas ↑ ↓")
    pg.click("#esc-lista > li >> nth=0 >> [data-accion=editar]")
    pg.fill("#esc-lista form [name=lugar]", "cocina de Ana")
    pg.click("#esc-lista form button[type=submit]")
    r.ok("escaleta: editar una escena", "COCINA DE ANA" in pg.locator("#esc-lista > li").first.inner_text().upper())
    pg.click("#esc-lista > li >> nth=1 >> [data-accion=eliminar]")
    menos = pg.locator("#esc-lista > li").count()
    pg.click("#esc-resumen button")
    r.ok("escaleta: eliminar y deshacer", menos == 2 and pg.locator("#esc-lista > li").count() == 3)
    pg.fill("#esc-titulo", "Mi corto")
    pg.wait_for_timeout(700)
    pg.reload(wait_until="networkidle")
    r.ok("escaleta: se conserva al recargar", pg.locator("#esc-lista > li").count() == 3 and pg.input_value("#esc-titulo") == "Mi corto")
    with pg.expect_download() as d:
        pg.click("[data-exportar=txt]")
    txt = Path(d.value.path()).read_text(encoding="utf-8")
    r.ok("escaleta: exporta TXT con encabezados de escena", txt.startswith("ESCALETA: MI CORTO") and "INT." in txt, txt[:60])
    with pg.expect_download() as d:
        pg.click("[data-exportar=json]")
    ruta = d.value.path()
    pg.click("#esc-nueva")
    pg.set_input_files("[data-importar]", ruta)
    pg.wait_for_timeout(300)
    r.ok("escaleta: importa el JSON como escaleta nueva", "importada" in pg.inner_text("[data-estado-export]"), pg.inner_text("[data-estado-export]"))
    pg.set_input_files("[data-importar]", archivo_malo)
    pg.wait_for_timeout(300)
    r.ok("escaleta: un archivo inválido da un mensaje claro", "No se pudo leer" in pg.inner_text("[data-estado-export]"))


def cine(b, base, r):
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.goto(base, wait_until="networkidle")
    nums = pg.evaluate("[...document.querySelectorAll('main>.seccion .slug')].map(s=>getComputedStyle(s,'::before').content)")
    r.ok("portada: los rótulos de sección se numeran como escenas", bool(nums) and all("counter(escena)" in n for n in nums), str(nums[:2]))
    n = pg.evaluate("document.querySelectorAll('.revela').length")
    h = pg.evaluate("document.documentElement.scrollHeight")
    for y in range(0, h, 500):
        pg.evaluate(f"scrollTo(0,{y})")
        pg.wait_for_timeout(30)
    pg.wait_for_timeout(700)
    r.ok("portada: las entradas suaves aparecen todas al recorrer la página", n > 0 and pg.evaluate("document.querySelectorAll('.revela:not(.visto)').length") == 0)
    r.ok("portada: la línea de progreso de lectura avanza", pg.evaluate("getComputedStyle(document.querySelector('.progreso-lectura span')).transform") != "none")
    pg.close()
    ctx = b.new_context(reduced_motion="reduce")
    pg = ctx.new_page()
    pg.goto(base, wait_until="networkidle")
    r.ok("portada: con «reducir movimiento» no hay entradas animadas", pg.evaluate("document.querySelectorAll('.revela').length") == 0)
    ctx.close()


def main():
    r = entorno.Resultado("laboratorio")
    base = entorno.base()
    sync_playwright = entorno.playwright()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(accept_downloads=True, viewport={"width": 1366, "height": 900})
        pg = ctx.new_page()
        err = []
        pg.on("pageerror", lambda e: err.append(str(e)[:150]))
        u = base + "laboratorio/"
        for nombre, f in (("ideas", lambda: ideas(pg, u, r)), ("personajes", lambda: personajes(pg, u, r)),
                          ("escaleta", lambda: escaleta(pg, u, r, str(Path(__file__)))), ("detalles de la portada", lambda: cine(b, base, r))):
            try:
                f()
            except Exception as ex:  # noqa: BLE001
                r.ok(f"{nombre}: la prueba terminó sin excepciones", False, f"{type(ex).__name__}: {str(ex)[:200]}")
        r.ok("laboratorio: sin errores de JavaScript", not err, str(err[:3]))
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
