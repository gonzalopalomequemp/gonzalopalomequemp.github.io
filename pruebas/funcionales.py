"""Pruebas funcionales: catálogo (búsqueda, filtros, orden, carga incremental, dirección compartible), recomendador,
compartir, buscador e índices del universo, catálogo de cartas, mapa, formulario de contacto, galería, escena oculta,
enlaces externos, y una generación en copia temporal para spoilers, indexación de fichas y Cuaderno/RSS.

    python3 pruebas/funcionales.py
    python3 pruebas/funcionales.py --sin-generacion   # sin la parte que regenera en una copia

No modifica el repositorio. Los enlaces externos se revisan en el HTML (formato y destino); su respuesta
real solo se comprueba si el entorno tiene salida a internet.
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

RAIZ = entorno.RAIZ


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s).lower()) if unicodedata.category(c) != "Mn")


def datos_fdg():
    t = (RAIZ / "fuera-de-guion" / "datos.js").read_text(encoding="utf-8")
    return json.loads(t[t.index("{"):t.rstrip().rstrip(";").rindex("}") + 1])


def numero(texto):
    m = re.search(r"de (\d+)", texto)
    return int(m.group(1)) if m else 0


def catalogo(pg, base, r):
    items = datos_fdg()["items"]
    total = len(items)
    cuenta = lambda: pg.inner_text("#cuenta")  # noqa: E731
    visibles = lambda: pg.evaluate("[...document.querySelectorAll('#resultados .obra-tit')].map(e=>e.textContent.trim())")  # noqa: E731
    pg.goto(base + "fuera-de-guion/catalogo/", wait_until="networkidle")
    r.ok("catálogo: muestra 24 de todos los registros al abrir", cuenta() == f"Mostrando 24 de {total} resultados", cuenta())
    pg.click("#mostrar-mas")
    pg.wait_for_timeout(200)
    r.ok("catálogo: «Mostrar más» suma 24", len(visibles()) == min(48, total), str(len(visibles())))
    reglas = {"categoria": lambda it, v: it["cat"] == v,
              "valoracion": lambda it, v: (it["nota"] is None) if v == "sin" else str(it["nota"]) == v,
              "anio": lambda it, v: int(v) in it["anios"], "mes": lambda it, v: it["mes"] == v}
    errores, probadas = [], 0
    for campo, regla in reglas.items():
        opciones = pg.evaluate(f"[...document.getElementById('f-{campo}').options].map(o=>o.value).filter(Boolean)")
        for v in opciones[:12]:
            pg.goto(f"{base}fuera-de-guion/catalogo/?{campo}={v}", wait_until="networkidle")
            esperado = sum(1 for it in items if regla(it, v))
            probadas += 1
            if numero(cuenta()) != esperado:
                errores.append(f"{campo}={v}: {numero(cuenta())} en vez de {esperado}")
    r.ok(f"catálogo: {probadas} opciones de filtro (categoría, valoración, año, mes) dan la cantidad correcta", not errores, str(errores[:3]))
    pg.goto(f"{base}fuera-de-guion/catalogo/?categoria=cine&valoracion=5&resenas=1", wait_until="networkidle")
    esperado = sum(1 for it in items if it["cat"] == "cine" and it["nota"] == 5 and it["slug"])
    r.ok("catálogo: filtros combinados (cine + 🎖️ + con reseña)", numero(cuenta()) == esperado, f"{cuenta()} / esperado {esperado}")
    for q, palabra in (("PARADISO", "paradiso"), ("obsesion", "obsesion"), ("toriyama", "toriyama")):
        pg.goto(base + "fuera-de-guion/catalogo/", wait_until="networkidle")
        pg.fill("#f-q", q)
        pg.wait_for_timeout(500)
        esperado = sum(1 for it in items if palabra in norm(" ".join(str(it.get(k, "")) for k in ("titulo", "autor", "anio", "texto", "tipo"))))
        obtenido = numero(cuenta())
        r.ok(f"catálogo: búsqueda «{q}» sin distinguir tildes ni mayúsculas", 1 <= obtenido <= max(esperado, 1) + 2,
             f"{obtenido} resultados (esperados ≈{esperado})")
    for orden in ("titulo", "valoracion", "antiguos", "recientes"):
        pg.goto(f"{base}fuera-de-guion/catalogo/?orden={orden}", wait_until="networkidle")
        t = visibles()
        if orden == "titulo":
            # mismo criterio que js/fuera-de-guion.js: sin tildes, en minúsculas y sin signos iniciales («¡Átame!» va en la A)
            ok = pg.evaluate("""t=>{const n=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/^[^a-z0-9]+/,'');
              return t.every((x,i)=>i===0||n(t[i-1]).localeCompare(n(x),'es')<=0)}""", t)
        elif orden == "valoracion":
            nota = {}
            for it in items:
                nota.setdefault(it["titulo"], it["nota"] if it["nota"] is not None else -1)
            ns = [nota.get(x, -1) for x in t]
            ok = all(ns[i - 1] >= ns[i] for i in range(1, len(ns)))
        else:
            mi = {}
            for it in items:
                mi.setdefault(it["titulo"], it["mi"])
            ms = [mi.get(x, 0) for x in t]
            ok = all((ms[i - 1] <= ms[i]) if orden == "recientes" else (ms[i - 1] >= ms[i]) for i in range(1, len(ms)))
        r.ok(f"catálogo: orden «{orden}» correcto en los primeros {len(t)}", ok and len(t) > 0, str(t[:4]))
    pg.goto(base + "fuera-de-guion/catalogo/", wait_until="networkidle")
    pg.select_option("#f-categoria", "musica")
    pg.select_option("#f-orden", "titulo")
    pg.wait_for_timeout(300)
    url = pg.url
    pg.goto(url, wait_until="networkidle")
    r.ok("catálogo: la dirección conserva filtros y orden al recargar", "categoria=musica" in url and pg.input_value("#f-orden") == "titulo"
         and pg.input_value("#f-categoria") == "musica", url)
    if pg.is_visible("#limpiar"):
        pg.click("#limpiar")
        pg.wait_for_timeout(300)
    r.ok("catálogo: «Limpiar» vuelve al estado inicial", cuenta() == f"Mostrando 24 de {total} resultados", cuenta())


def recomendador(pg, base, r):
    pg.goto(base + "fuera-de-guion/recomendame/", wait_until="networkidle")
    vistas = []
    for _ in range(12):
        pg.click("#recomendador button[type=submit]")
        pg.wait_for_timeout(120)
        el = pg.query_selector("#recomendacion .obra-tit")
        vistas.append(el.text_content().strip() if el else "")  # textContent: el título se muestra en mayúsculas por CSS
    r.ok("recomendador: devuelve una obra cada vez", all(vistas), str(vistas[:3]))
    r.ok("recomendador: nunca repite la anterior", all(vistas[i] != vistas[i - 1] for i in range(1, len(vistas))), str(vistas))
    validas = {it["titulo"] for it in datos_fdg()["items"] if it["nota"] in (4, 5)}
    r.ok("recomendador: solo recomienda obras 🎖️ o 👍", all(v in validas for v in vistas), str([v for v in vistas if v not in validas][:3]))
    pg.select_option("#r-categoria", "libros")
    pg.select_option("#r-valoracion", "5")
    pg.wait_for_timeout(200)
    r.ok("recomendador: el contador reacciona a los filtros", "obra" in pg.inner_text("#opciones").lower(), pg.inner_text("#opciones"))


def compartir(b, base, r):
    ctx = b.new_context()
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    pg = ctx.new_page()
    pg.goto(base + "fuera-de-guion/resenas/hamnet-2025/", wait_until="networkidle")
    btn = pg.query_selector("#compartir")
    if not r.ok("compartir: hay botón en la página de reseña", btn is not None):
        ctx.close()
        return
    url = btn.get_attribute("data-url") or pg.url
    if pg.evaluate("!!navigator.share"):
        r.aviso("compartir con el menú del sistema (Web Share)", "el navegador de prueba tiene navigator.share: el diálogo no se puede automatizar")
    else:
        btn.click()
        pg.wait_for_timeout(400)
        copiado = pg.evaluate("navigator.clipboard.readText()")
        r.ok("compartir: sin Web Share copia el enlace y avisa", copiado == url and "copiado" in pg.inner_text("#estado-compartir").lower(),
             f"copiado={copiado!r}, aviso={pg.inner_text('#estado-compartir')!r}")
    r.ok("compartir: el enlace es la dirección pública de la página", url.startswith(entorno.SITIO + "/fuera-de-guion/resenas/hamnet-2025"), url)
    ctx.close()
    ctx = b.new_context()
    p2 = ctx.new_page()
    p2.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('sin permiso'))}})")
    p2.goto(base + "fuera-de-guion/resenas/hamnet-2025/", wait_until="networkidle")
    p2.click("#compartir")
    p2.wait_for_timeout(300)
    r.ok("compartir: si no se puede copiar, muestra el enlace para copiar a mano", p2.is_visible("#enlace-obra"))
    ctx.close()


def universo(pg, base, r):
    pg.goto(base + "universo/", wait_until="networkidle")
    pg.fill("#b-q", "kotar")
    pg.wait_for_timeout(300)
    enlaces = pg.evaluate("[...document.querySelectorAll('#resultados-uni a')].map(a=>a.getAttribute('href'))")
    r.ok("universo: el buscador global encuentra «kotar» y enlaza su ficha", any("personajes/kotar/" in (h or "") for h in enlaces), str(enlaces[:3]))
    pg.fill("#b-q", "KÓTÁR")
    pg.wait_for_timeout(300)
    r.ok("universo: el buscador ignora tildes y mayúsculas", pg.evaluate("document.querySelectorAll('#resultados-uni a').length") >= 1)
    pg.goto(base + "universo/personajes/", wait_until="networkidle")
    total = pg.evaluate("document.querySelectorAll('#indice > li').length")
    pg.fill("#f-q", "kotar")
    pg.wait_for_timeout(400)
    n = pg.evaluate("[...document.querySelectorAll('#indice > li')].filter(l=>!l.hidden).length")
    r.ok("universo: el índice de personajes filtra por texto", 1 <= n < total, f"{n} de {total}")
    pg.fill("#f-q", "")
    opciones = pg.evaluate("[...document.getElementById('f-afinidad').options].map(o=>o.value).filter(Boolean)")
    if opciones:
        pg.select_option("#f-afinidad", opciones[0])
        pg.wait_for_timeout(400)
        esperado = pg.evaluate("v=>[...document.querySelectorAll('#indice > li')].filter(l=>l.dataset.afinidad===v).length", opciones[0])
        n = pg.evaluate("[...document.querySelectorAll('#indice > li')].filter(l=>!l.hidden).length")
        r.ok("universo: el filtro de afinidad muestra solo esa afinidad", n == esperado and n > 0, f"{n} / {esperado}")
    cartas = json.loads((RAIZ / "xunniverse" / "data" / "cards.json").read_text(encoding="utf-8"))
    pg.goto(base + "universo/cartas/", wait_until="networkidle")
    r.ok("cartas: lee todas las cartas del juego", str(len(cartas)) in pg.inner_text("#cuenta-cartas"), pg.inner_text("#cuenta-cartas"))
    pg.select_option("#c-tipo", "P")
    pg.wait_for_timeout(400)
    esperado = sum(1 for c in cartas if c.get("t") == "P")
    r.ok("cartas: el filtro por tipo coincide con el juego", str(esperado) in pg.inner_text("#cuenta-cartas"), pg.inner_text("#cuenta-cartas"))
    pg.click("#cartas li button >> nth=0")
    pg.wait_for_timeout(300)
    abierto = pg.evaluate("document.getElementById('visor-carta').open")
    n1 = pg.inner_text("#vc-num")
    pg.click("#vc-sig")
    pg.wait_for_timeout(200)
    n2 = pg.inner_text("#vc-num")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(200)
    r.ok("cartas: el visor abre, pasa a la siguiente y cierra con Escape",
         abierto and n1 != n2 and not pg.evaluate("document.getElementById('visor-carta').open"), f"{n1} → {n2}")
    if pg.is_visible("#mas-cartas"):
        antes = pg.evaluate("document.querySelectorAll('#cartas li').length")
        pg.click("#mas-cartas")
        pg.wait_for_timeout(300)
        r.ok("cartas: «Mostrar más» suma cartas", pg.evaluate("document.querySelectorAll('#cartas li').length") > antes)
    pg.goto(base + "universo/mapa/", wait_until="networkidle")
    valor = pg.evaluate("[...document.getElementById('m-foco').options].map(o=>o.value).filter(Boolean)[0]")
    pg.select_option("#m-foco", valor)
    pg.wait_for_timeout(400)
    vis = pg.evaluate("[...document.querySelectorAll('.lista-conexiones > li')].filter(l=>!l.hidden).map(l=>l.dataset.nodo)")
    r.ok("mapa: elegir un personaje deja solo sus conexiones en la lista", vis == [valor], str(vis[:3]))


def contacto(pg, base, r):
    pg.goto(base + "#contacto", wait_until="networkidle")
    form = pg.query_selector("#contacto form")
    if not r.ok("contacto: hay formulario", form is not None):
        return
    form.evaluate("f=>f.requestSubmit()")
    pg.wait_for_timeout(300)
    invalidos = pg.evaluate("document.querySelectorAll('#contacto [aria-invalid=true]').length")
    r.ok("contacto: enviar vacío marca los campos obligatorios (aria-invalid) sin enviar", invalidos >= 3, f"{invalidos} campos")
    r.ok("contacto: el texto avisa que no envía por su cuenta (sin Formspree)", "no envía" in pg.inner_text("#contacto").lower())


def galeria_y_escena(pg, base, r):
    pg.goto(base + "obra/hojeos/", wait_until="networkidle")
    pg.click(".galeria button >> nth=0")
    pg.wait_for_timeout(300)
    ok = pg.evaluate("document.getElementById('visor').open")
    pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(200)
    txt = pg.inner_text("#visor-cont")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(200)
    r.ok("galería: abre, avanza con flecha y cierra con Escape devolviendo el foco",
         ok and "2 de" in txt and not pg.evaluate("document.getElementById('visor').open")
         and pg.evaluate("document.activeElement.closest('.galeria')!==null"), txt)
    pg.goto(base, wait_until="networkidle")
    r.ok("escena oculta: sin texto en datos/portada.js no aparece el botón", not pg.query_selector("button.post-creditos"))

    def ruta(route):
        resp = route.fetch()
        cuerpo = resp.text().replace("escenaOculta: ``", "escenaOculta: `INT. PRUEBA – NOCHE\n\nTexto de prueba.\n\nPERSONAJE\nUna línea.`")
        route.fulfill(response=resp, body=cuerpo)
    pg.route("**/datos/portada.js*", ruta)  # el texto de prueba existe solo en el navegador de prueba
    pg.goto(base, wait_until="networkidle")
    b = pg.query_selector("button.post-creditos")
    if r.ok("escena oculta: con texto aparece el botón", b is not None):
        b.click()
        pg.wait_for_timeout(300)
        abierto = pg.evaluate("!!document.querySelector('dialog.escena-oculta[open]')")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(200)
        r.ok("escena oculta: el botón abre la escena y Escape devuelve el foco",
             abierto and pg.evaluate("document.activeElement.classList.contains('post-creditos')"))
    pg.unroute("**/datos/portada.js*")


def externos(r):
    hrefs = {}
    for p in RAIZ.rglob("*.html"):
        if set(p.relative_to(RAIZ).parts) & entorno.FUERA:
            continue
        for m in re.finditer(r'<a\b[^>]*href="(https?://[^"]+)"[^>]*>', p.read_text(encoding="utf-8")):
            if "gonzalopalomequemp.github.io" not in m.group(1):
                hrefs.setdefault(m.group(1), []).append((p.relative_to(RAIZ).as_posix(), m.group(0)))
    r.datos["enlaces_externos"] = {u: sorted({x[0] for x in v}) for u, v in hrefs.items()}
    r.ok(f"enlaces externos: los {len(hrefs)} usan https", all(u.startswith("https://") for u in hrefs))
    nuevas = [u for u, v in hrefs.items() for _, a in v if 'target="_blank"' in a and "noopener" not in a]
    r.ok("enlaces externos: los que abren otra pestaña llevan rel=noopener", not nuevas, str(nuevas[:3]))
    for u in sorted(hrefs):
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (pruebas del sitio)"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                r.ok(f"enlace externo responde: {u}", resp.status < 400, str(resp.status))
        except Exception as ex:  # noqa: BLE001
            r.aviso(f"enlace externo: {u}", f"no se pudo comprobar desde este entorno ({type(ex).__name__}: {str(ex)[:70]})")


def generacion_en_copia(r):
    """Spoilers (advertir/omitir), indexación automática de una ficha completada y Cuaderno (página + RSS),
    regenerando en una copia temporal. El repositorio no se toca."""
    tmp = Path(tempfile.mkdtemp(prefix="sitio-prueba-"))
    copia = tmp / "sitio"
    shutil.copytree(RAIZ, copia, ignore=shutil.ignore_patterns(".git", "node_modules", "resultados", "__pycache__",
                                                               "cuaderno-vista-previa", "ediciones-manuales-respaldo"))
    try:
        dp = copia / "datos" / "universo" / "personajes.json"
        pers = json.loads(dp.read_text(encoding="utf-8"))
        clave = "kotar" if "kotar" in pers["fichas"] else next(iter(pers["fichas"]))
        pers["fichas"][clave]["biografia"] = ["Párrafo público de prueba.", {"texto": "SECRETO-DE-PRUEBA", "spoiler": True}]
        dp.write_text(json.dumps(pers, ensure_ascii=False, indent=1), encoding="utf-8")
        ejemplo = sorted((copia / "contenido" / "cuaderno" / "ejemplos").glob("*.md"))[0]
        texto = ejemplo.read_text(encoding="utf-8")
        if re.search(r"(?m)^estado:", texto):
            texto = re.sub(r"(?m)^estado:.*$", "estado: publicado", texto)
        (copia / "contenido" / "cuaderno" / "articulos" / ejemplo.name).write_text(texto, encoding="utf-8")
        conf = copia / "datos" / "universo" / "config.json"
        for modo in ("advertir", "omitir"):
            c = json.loads(conf.read_text(encoding="utf-8"))
            c["spoilers"] = modo
            conf.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding="utf-8")
            res = subprocess.run([sys.executable, "herramientas/generar_sitio.py", "--forzar"], cwd=copia, capture_output=True, text=True)
            if not r.ok(f"generación en copia con spoilers «{modo}»", res.returncode == 0, (res.stdout + res.stderr)[-300:]):
                return
            ficha = (copia / "universo" / "personajes" / clave / "index.html").read_text(encoding="utf-8")
            todo = " ".join(p.read_text(encoding="utf-8", errors="ignore") for p in (copia / "universo").rglob("*") if p.is_file())
            if modo == "advertir":
                r.ok("spoilers «advertir»: el texto queda tapado detrás de un botón", re.search(r"<details[^>]*spoiler.*?SECRETO-DE-PRUEBA", ficha, re.S) is not None)
                r.ok("ficha completada: deja de tener noindex y entra en el sitemap",
                     'name="robots"' not in ficha and f"/universo/personajes/{clave}/" in (copia / "sitemap.xml").read_text(encoding="utf-8"))
                desc = re.search(r'<meta name="description" content="([^"]*)"', ficha).group(1)
                r.ok("spoilers: el texto con spoiler no entra en la descripción para redes", "SECRETO-DE-PRUEBA" not in desc)
            else:
                r.ok("spoilers «omitir»: el texto no aparece en ninguna página ni en el buscador", "SECRETO-DE-PRUEBA" not in todo)
        arts = [p for p in (copia / "cuaderno").glob("*/index.html") if p.parent.name != "categoria"]
        r.ok("Cuaderno: un artículo publicado genera su página", len(arts) >= 1, str([a.parent.name for a in arts]))
        try:
            canal = ET.parse(copia / "cuaderno" / "feed.xml").getroot().find("channel")
            r.ok("Cuaderno: el RSS es XML válido y lista el artículo", len(canal.findall("item")) >= 1 and canal.find("title") is not None)
        except ET.ParseError as ex:
            r.ok("Cuaderno: el RSS es XML válido", False, str(ex))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    try:
        canal = ET.parse(RAIZ / "cuaderno" / "feed.xml").getroot().find("channel")
        r.ok("Cuaderno: el RSS publicado es XML válido", canal is not None and canal.find("link") is not None)
    except ET.ParseError as ex:
        r.ok("Cuaderno: el RSS publicado es XML válido", False, str(ex))


def main():
    r = entorno.Resultado("funcionales")
    base = entorno.base()
    sync_playwright = entorno.playwright()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1366, "height": 900})
        pg = ctx.new_page()
        errores_js = []
        pg.on("pageerror", lambda e: errores_js.append(str(e)[:150]))
        for nombre, f in (("catálogo", catalogo), ("recomendador", recomendador), ("universo", universo),
                          ("contacto", contacto), ("galería y escena", galeria_y_escena)):
            try:
                f(pg, base, r)
            except Exception as ex:  # noqa: BLE001
                r.ok(f"{nombre}: la prueba terminó sin excepciones", False, f"{type(ex).__name__}: {str(ex)[:200]}")
        try:
            compartir(b, base, r)
        except Exception as ex:  # noqa: BLE001
            r.ok("compartir: la prueba terminó sin excepciones", False, f"{type(ex).__name__}: {str(ex)[:200]}")
        r.ok("sin errores de JavaScript durante las pruebas", not errores_js, str(errores_js[:3]))
        b.close()
    externos(r)
    if "--sin-generacion" not in sys.argv:
        generacion_en_copia(r)
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
