"""Pruebas en navegador (Chromium con Playwright) de las plantillas del sitio:
desborde horizontal, errores de JavaScript y de carga, accesibilidad (axe-core, después de recorrer la página),
saltos de diseño (CLS), teclado, foco visible, movimiento reducido y menú móvil.

    python3 pruebas/navegador.py            # 7 anchos (320 a 1920)
    python3 pruebas/navegador.py --rapido   # solo 375 y 1440
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

ANCHOS = [375, 1440] if "--rapido" in sys.argv else [320, 375, 390, 768, 1024, 1440, 1920]
PLANTILLAS = ["", "obra/hojeos/", "proyectos/pienso-en-ti/", "fuera-de-guion/", "fuera-de-guion/catalogo/",
              "fuera-de-guion/en-numeros/", "fuera-de-guion/obras-maestras/", "fuera-de-guion/recomendame/", "fuera-de-guion/resumen/2026/",
              "fuera-de-guion/resenas/hamnet-2025/", "universo/", "universo/personajes/", "universo/personajes/kotar/", "universo/mundos/",
              "universo/historias/", "universo/historias/el-portal/", "universo/cronologia/", "universo/mapa/", "universo/cartas/",
              "universo/entidades/", "cuaderno/", "laboratorio/", "laboratorio/ideas/", "laboratorio/personajes/", "laboratorio/escaleta/",
              "sobre-mi/", "en/about/", "404.html", "xunniverse/", "xunniverse/reglas.html"]
# Servicios de terceros que el entorno de prueba puede no alcanzar (se informan aparte: no son fallas del sitio)
EXTERNOS = ("fonts.googleapis", "fonts.gstatic", "youtube", "formspree", "hivemq", "emqx", "mosquitto")
CLS_JS = """window.__cls=0;window.__clsSrc=[];new PerformanceObserver(l=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;
window.__cls+=e.value;(e.sources||[]).forEach(s=>s.node&&s.node.nodeType===1&&window.__clsSrc.push(s.node.tagName.toLowerCase()+(s.node.id?'#'+s.node.id:'')+'.'+String(s.node.className).split(' ')[0]))}})
.observe({type:'layout-shift',buffered:true});"""
# Foco visible: contorno o sombra en el elemento, en ::before/::after (tarjetas con enlace extendido),
# en un contenedor cercano (:focus-within) o, en SVG, un trazo en sus hijos.
FOCO_JS = """()=>{const e=document.activeElement;if(!e||e===document.body)return null;
const vis=(cs)=>cs&&((cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0)||(cs.boxShadow&&cs.boxShadow!=='none'));
let ok=vis(getComputedStyle(e))||vis(getComputedStyle(e,'::after'))||vis(getComputedStyle(e,'::before'));
let p=e.parentElement;for(let i=0;i<3&&p&&!ok;i++,p=p.parentElement){ok=vis(getComputedStyle(p))}
if(!ok&&e instanceof SVGElement){ok=[...e.querySelectorAll('*')].some(x=>{const c=getComputedStyle(x);return c.stroke&&c.stroke!=='none'&&parseFloat(c.strokeWidth)>=2})}
const r=e.getBoundingClientRect();
return {id:(e.id?'#'+e.id:e.tagName.toLowerCase())+' «'+(e.textContent||e.value||'').trim().slice(0,30)+'»',ok,oculto:r.width===0||r.height===0}}"""


def recorrer(pg):
    h = pg.evaluate("document.documentElement.scrollHeight")
    for y in range(0, min(h, 40000), 500):
        pg.evaluate(f"scrollTo(0,{y})")
        pg.wait_for_timeout(25)
    pg.wait_for_timeout(500)
    pg.evaluate("scrollTo(0,0)")


def main():
    r = entorno.Resultado("navegador")
    base = entorno.base()
    axe = entorno.axe_js()
    if not axe:
        r.aviso("accesibilidad con axe-core", "falta pruebas/node_modules (ejecutá: cd pruebas && npm install)")
    externos_fallidos = set()
    sync_playwright = entorno.playwright()
    with sync_playwright() as p:
        # sin --hide-scrollbars: las barras de desplazamiento ocupan lugar, como en Windows (importa para el CLS)
        b = p.chromium.launch(ignore_default_args=["--hide-scrollbars"])
        for w in ANCHOS:
            ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 780})
            ctx.add_init_script(CLS_JS)
            pg = ctx.new_page()
            err = []

            def registrar(texto, url=""):
                if any(x in (url or texto) for x in EXTERNOS):
                    externos_fallidos.add((url or texto)[:90])
                else:
                    err.append(texto[:160])
            pg.on("pageerror", lambda e: err.append("JS: " + str(e)[:160]))
            pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and registrar(m.text))
            pg.on("requestfailed", lambda q: registrar("no cargó " + q.url, q.url))
            pg.on("response", lambda q: q.status >= 400 and not q.url.endswith("404.html") and registrar(f"{q.status} {q.url}", q.url))
            for u in PLANTILLAS:
                err.clear()
                pg.goto(base + u, wait_until="networkidle", timeout=45000)
                pg.wait_for_timeout(300)
                cls = pg.evaluate("window.__cls")
                src = pg.evaluate("[...new Set(window.__clsSrc)].slice(0,3)")
                ancho = pg.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
                r.ok(f"{u or '/'} @{w}: sin desborde horizontal", ancho[0] <= ancho[1], f"{ancho[0]} > {ancho[1]}")
                r.ok(f"{u or '/'} @{w}: sin errores de JavaScript ni de carga", not err, str(err[:2]))
                if not u.startswith("xunniverse"):
                    r.ok(f"{u or '/'} @{w}: CLS de carga < 0,1", cls < 0.1, f"{cls:.3f} {src}")
                if axe and w in (375, 1440):
                    recorrer(pg)
                    pg.add_script_tag(content=axe)
                    v = pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})"
                                    ".then(r=>r.violations.map(v=>v.id+' ('+v.nodes.length+'): '+v.nodes[0].target.join(' ')))")
                    r.ok(f"{u or '/'} @{w}: sin violaciones WCAG 2.2 AA (axe)", not v, str(v[:3]))
                if w == 1440 and not u.startswith("xunniverse"):
                    pg.goto(base + u, wait_until="networkidle")
                    pg.keyboard.press("Tab")
                    primero = pg.evaluate("document.activeElement.getAttribute('href')")
                    r.ok(f"{u or '/'}: el primer Tab lleva a «Saltar al contenido»", primero == "#contenido", str(primero))
                    sin = []
                    for _ in range(40):
                        pg.keyboard.press("Tab")
                        d = pg.evaluate(FOCO_JS)
                        if not d:
                            break
                        if not d["ok"] and not d["oculto"]:
                            sin.append(d["id"])
                    r.ok(f"{u or '/'}: foco visible en los primeros 40 elementos", not sin, str(sorted(set(sin))[:4]))
            ctx.close()
        # movimiento reducido
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg = ctx.new_page()
        for u in ["", "obra/hojeos/", "universo/", "universo/mapa/", "laboratorio/", "sobre-mi/", "xunniverse/"]:
            pg.goto(base + u, wait_until="networkidle")
            pg.wait_for_timeout(600)
            anim = pg.evaluate("document.getAnimations().filter(a=>a.playState==='running'&&(a.effect.getTiming().iterations===Infinity||a.effect.getTiming().duration>400)).length")
            r.ok(f"{u or '/'}: sin animaciones largas con «reducir movimiento»", anim == 0, f"{anim} animaciones")
        ctx.close()
        # ---- navegación principal: destinos, menús desplegables (escritorio) y panel (móvil) ----
        DESTINOS = {"#obra", "#desarrollo", "fuera-de-guion/", "universo/", "xunniverse/", "cuaderno/", "laboratorio/",
                    "sobre-mi/", "#servicios", "#contacto"}
        ctx = b.new_context(viewport={"width": 1024, "height": 768})
        pg = ctx.new_page()
        pg.goto(base + "obra/hojeos/", wait_until="networkidle")
        hrefs = pg.evaluate("[...document.querySelectorAll('#menu a')].map(a=>a.getAttribute('href').replace(/^(\\.\\.\\/)+/,''))")
        r.ok("navegación: el menú lleva a todos los destinos (obra, proyectos, Fuera de guion, universo, juego, Cuaderno, Laboratorio, Sobre mí, servicios, contacto)",
             DESTINOS <= set(hrefs), str(sorted(DESTINOS - set(hrefs))))
        r.ok("navegación: a 1024 px se ve completa, sin botón «Menú»", pg.is_visible("#menu .nav-lista") and not pg.is_visible("#boton-menu"))
        ancho = pg.evaluate("[document.querySelector('.barra-in').scrollWidth, document.querySelector('.barra-in').clientWidth]")
        r.ok("navegación: a 1024 px entra en una línea", ancho[0] <= ancho[1], str(ancho))
        r.ok("navegación: la sección activa (Obra) tiene indicador", pg.evaluate("document.querySelector('.nav-item.activo .nav-boton')?.textContent.includes('Obra')"))
        boton = "button[aria-controls=sub-obra]"
        pg.click(boton)
        r.ok("desplegable: clic abre (aria-expanded=true y lista visible)", pg.get_attribute(boton, "aria-expanded") == "true" and pg.is_visible("#sub-obra"))
        pg.mouse.click(900, 600)
        r.ok("desplegable: clic afuera cierra", pg.get_attribute(boton, "aria-expanded") == "false" and not pg.is_visible("#sub-obra"))
        pg.focus(boton)
        pg.keyboard.press("Enter")
        r.ok("desplegable: Enter abre", pg.get_attribute(boton, "aria-expanded") == "true")
        pg.keyboard.press("Escape")
        r.ok("desplegable: Escape cierra y devuelve el foco al botón",
             pg.get_attribute(boton, "aria-expanded") == "false" and pg.evaluate("document.activeElement.getAttribute('aria-controls')") == "sub-obra")
        pg.keyboard.press("ArrowDown")
        r.ok("desplegable: flecha abajo abre y enfoca el primer enlace", pg.evaluate("document.activeElement.textContent") == "Cortometrajes")
        pg.keyboard.press("ArrowDown")
        r.ok("desplegable: flechas recorren los enlaces", pg.evaluate("document.activeElement.textContent") == "Proyectos en desarrollo")
        pg.keyboard.press("Tab")
        r.ok("desplegable: Tab fuera del grupo lo cierra", pg.get_attribute(boton, "aria-expanded") == "false")
        pg.click("button[aria-controls=sub-xunniverse]")
        pg.click("button[aria-controls=sub-escritura]")
        r.ok("desplegable: abrir otro cierra el anterior", pg.get_attribute("button[aria-controls=sub-xunniverse]", "aria-expanded") == "false"
             and pg.is_visible("#sub-escritura"))
        ctx.close()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        pg.goto(base + "obra/hojeos/", wait_until="networkidle")
        pg.click("#boton-menu")
        pg.wait_for_timeout(250)
        r.ok("menú móvil: abre a pantalla completa y marca aria-expanded",
             pg.is_visible("#menu") and pg.get_attribute("#boton-menu", "aria-expanded") == "true"
             and pg.evaluate("Math.round(document.getElementById('menu').getBoundingClientRect().width) >= document.documentElement.clientWidth"))
        r.ok("menú móvil: el foco entra al menú", pg.evaluate("document.getElementById('menu').contains(document.activeElement)"))
        r.ok("menú móvil: todos los grupos desplegados y la firma «Fundido a negro.»",
             pg.evaluate("[...document.querySelectorAll('#menu .nav-sub')].every(u=>u.offsetParent)") and pg.locator("#menu .menu-pie").count() == 1)
        r.ok("menú móvil: el resto de la página queda inerte", pg.evaluate("document.getElementById('contenido').inert"))
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(250)
        r.ok("menú móvil: Escape cierra y devuelve el foco al botón", not pg.is_visible("#menu") and pg.evaluate("document.activeElement.id") == "boton-menu")
        ctx.close()
        # portada: los dos botones visibles sin desplazar a 390 × 844
        for w, h in ((390, 844), (1440, 900), (1024, 768)):
            ctx = b.new_context(viewport={"width": w, "height": h})
            pg = ctx.new_page()
            pg.goto(base, wait_until="networkidle")
            abajo = pg.evaluate("[...document.querySelectorAll('.portada .acciones a')].map(a=>a.getBoundingClientRect().bottom)")
            r.ok(f"portada {w}×{h}: «Explorar mi obra» y «Trabajemos juntos» visibles sin desplazar", len(abajo) == 2 and max(abajo) <= h, str(abajo))
            ctx.close()
        # filmoteca de la portada (fase 2B)
        filmoteca(b, base, r)
        b.close()
    for x in sorted(externos_fallidos):
        r.aviso("servicio de terceros no alcanzado desde el entorno de prueba", x)
    return r.fin()


ESTADO_FIL = """(() => { const a = document.querySelector('.fil-cuadro.activo'), m = document.querySelector('.fil-marco').getBoundingClientRect();
  return { id: a.id, obra: a.dataset.obra, credito: a.querySelector('.fil-credito').textContent, ficha: a.querySelector('.fil-ficha').getAttribute('href'),
           visibles: document.querySelectorAll('.fil-cuadro:not([hidden])').length, caja: [Math.round(m.width), Math.round(m.height)],
           actual: [...document.querySelectorAll('.fil-punto')].findIndex(p => p.getAttribute('aria-current') === 'true') }; })()"""


def filmoteca(b, base, r):
    """Filmoteca: fotograma inicial fijo, cinco estados, créditos con año, fichas, teclado, toque, carga diferida y movimiento reducido."""
    esperado = [("Pulseada", "2020", "obra/pulseada/"), ("Hojeos", "2021", "obra/hojeos/"), ("Disonancia", "2020", "obra/disonancia/"),
                ("Gracias, Luna", "2023", "obra/gracias-luna/"), ("Solapero", "2020", "obra/solapero/")]
    for w, h in ((1440, 900), (390, 844)):
        ctx = b.new_context(viewport={"width": w, "height": h})
        pg = ctx.new_page()
        errores, pedidas = [], []
        pg.on("pageerror", lambda ex: errores.append(str(ex)))
        pg.on("request", lambda q: pedidas.append(q.url) if "/img/portada/filmoteca/" in q.url else None)
        for _ in range(3):  # sin azar: siempre arranca en Pulseada
            pg.goto(base, wait_until="networkidle")
            if pg.evaluate(ESTADO_FIL)["obra"] != "Pulseada":
                break
        e0 = pg.evaluate(ESTADO_FIL)
        r.ok(f"filmoteca {w}: el fotograma inicial es siempre Pulseada 02", e0["obra"] == "Pulseada" and "pulseada-2" in pg.evaluate("document.querySelector('.fil-cuadro.activo img').currentSrc"))
        r.ok(f"filmoteca {w}: al cargar solo se piden la primera imagen y la siguiente (no las cinco)",
             len({u.rsplit('/', 1)[1].rsplit('-', 1)[0] for u in pedidas}) <= 2, str(pedidas))
        cajas, bien = set(), True
        for n, (obra, anio, ficha) in enumerate(esperado):
            if n:
                pg.click('.fil-flecha[data-paso="1"]')
                pg.wait_for_timeout(700)
            e_ = pg.evaluate(ESTADO_FIL)
            cajas.add(tuple(e_["caja"]))
            bien &= (e_["obra"] == obra and e_["credito"] == f"Fotograma de {obra} ({anio})" and e_["ficha"] == ficha
                     and e_["visibles"] == 1 and e_["actual"] == n)
        r.ok(f"filmoteca {w}: los cinco estados en orden, con crédito y año reales, enlace a la ficha e indicador de posición", bien)
        r.ok(f"filmoteca {w}: el marco no cambia de tamaño entre fotogramas", len(cajas) == 1, str(cajas))
        pg.click('.fil-flecha[data-paso="1"]')
        pg.wait_for_timeout(700)
        r.ok(f"filmoteca {w}: «siguiente» después del último vuelve al primero", pg.evaluate(ESTADO_FIL)["obra"] == "Pulseada")
        r.ok(f"filmoteca {w}: anuncia el cambio a los lectores de pantalla", "1 de 5: Pulseada (2020)" in pg.text_content("#fil-estado"))
        if w > 1000:
            pg.focus(".fil-punto")
            pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(650)
            a = pg.evaluate(ESTADO_FIL)
            pg.keyboard.press("End"); pg.wait_for_timeout(650)
            z = pg.evaluate(ESTADO_FIL)
            pg.keyboard.press("Home"); pg.wait_for_timeout(650)
            h_ = pg.evaluate(ESTADO_FIL)
            r.ok("filmoteca: teclado (→, Fin, Inicio) y el foco acompaña al indicador activo",
                 a["obra"] == "Hojeos" and z["obra"] == "Solapero" and h_["obra"] == "Pulseada"
                 and pg.evaluate("document.activeElement.getAttribute('aria-current')") == "true")
            pg.click(".fil-punto >> nth=3"); pg.wait_for_timeout(650)
            r.ok("filmoteca: los indicadores de posición se pueden elegir", pg.evaluate(ESTADO_FIL)["obra"] == "Gracias, Luna")
            r.ok("filmoteca: el fotograma oculto queda fuera del orden de tabulación (inert)",
                 pg.evaluate("[...document.querySelectorAll('.fil-cuadro:not(.activo)')].every(c => c.hidden || c.inert)"))
            r.ok("filmoteca: no avanza sola (sin reproducción automática)",
                 (pg.wait_for_timeout(6000) or True) and pg.evaluate(ESTADO_FIL)["obra"] == "Gracias, Luna")
        else:
            caja = pg.query_selector(".fil-marco").bounding_box()
            y = caja["y"] + caja["height"] / 2
            cdp = ctx.new_cdp_session(pg)
            for tipo, x in (("touchStart", caja["x"] + caja["width"] * .8), ("touchMove", caja["x"] + caja["width"] * .5), ("touchEnd", caja["x"] + caja["width"] * .2)):
                cdp.send("Input.dispatchTouchEvent", {"type": tipo, "touchPoints": [] if tipo == "touchEnd" else [{"x": x, "y": y}]})
            pg.wait_for_timeout(700)
            r.ok("filmoteca 390: deslizar a la izquierda muestra el siguiente fotograma", pg.evaluate(ESTADO_FIL)["obra"] == "Hojeos")
        r.ok(f"filmoteca {w}: sin errores de JavaScript", not errores, "; ".join(errores))
        ctx.close()
    # «reducir movimiento»: sin fundido
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    pg = ctx.new_page()
    pg.goto(base, wait_until="networkidle")
    r.ok("filmoteca: con «reducir movimiento» no hay fundido", pg.evaluate("getComputedStyle(document.querySelector('.fil-cuadro')).transitionDuration") in ("0s", "0s, 0s"))
    ctx.close()
    # sin JavaScript: se ve el primer fotograma con su ficha y no aparecen controles
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, java_script_enabled=False)
    pg = ctx.new_page()
    pg.goto(base, wait_until="load")
    r.ok("filmoteca sin JavaScript: se ve Pulseada con su ficha y los controles no aparecen",
         pg.is_visible(".fil-cuadro.activo img") and pg.is_visible(".fil-cuadro.activo .fil-ficha") and not pg.is_visible(".fil-controles"))
    ctx.close()


if __name__ == "__main__":
    sys.exit(main())
