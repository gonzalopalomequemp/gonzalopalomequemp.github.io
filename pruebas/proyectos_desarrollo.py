#!/usr/bin/env python3
"""Proyectos en desarrollo (fase 2E): catálogo «En desarrollo» de la portada y fichas proyectos/<slug>/.

Comprueba contra datos/proyectos.json (la fuente de verdad):
- todos los proyectos, el orden editorial, la numeración, el conteo real y el universo compartido aparte;
- logline, formato y género exactos de los datos; ningún porcentaje ni dato inventado;
- arte conceptual: versiones web que existen, sin ampliar, con dimensiones reservadas, carga diferida y alt;
- filtros generados desde los datos (solo formatos con proyectos), cuenta de resultados y restablecer;
- fichas: ubicación, imagen ampliable, contacto contextual (mailto con asunto), anterior / siguiente y regreso;
- en el navegador: sin errores de JavaScript, sin desborde de 320 a 1440 px, axe sin violaciones, teclado,
  visor (Escape devuelve el foco), tamaño táctil de los filtros y «reducir movimiento».

    python3 pruebas/proyectos_desarrollo.py
"""
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import entorno  # noqa: E402

RAIZ = AQUI.parent
ANCHOS = (320, 390, 768, 1024, 1440)


def texto(t):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))).strip()


def main():
    r = entorno.Resultado("proyectos_desarrollo")
    d = json.loads((RAIZ / "datos/proyectos.json").read_text(encoding="utf-8"))
    todos, orden, universo = d["proyectos"], d["orden"], d.get("universo_compartido")
    historias = [s for s in orden if s != universo]
    portada = (RAIZ / "index.html").read_text(encoding="utf-8")
    bloque = re.search(r"<!-- PROYECTOS:INICIO.*?<!-- PROYECTOS:FIN -->", portada, re.S).group(0)
    plano = texto(bloque)

    # ---- datos
    r.ok("datos: todos los proyectos de 'orden' existen y no sobra ninguno", set(orden) == set(todos), str(sorted(set(todos) ^ set(orden))))
    r.ok("datos: el universo compartido es un proyecto registrado (Xunniverse)", universo in todos, str(universo))
    for s in historias:
        pt = todos[s].get("portada") or {}
        src = RAIZ / pt.get("src", "-")
        r.ok(f"datos {s}: arte conceptual original presente, con alt y rotulado como arte conceptual",
             src.is_file() and pt.get("alt", "").startswith("Arte conceptual") and pt.get("tipo") == "Arte conceptual", pt.get("src", ""))

    # ---- catálogo (HTML generado)
    r.ok("catálogo: conserva el encabezado original de la sección",
         "INT. ESCRITORIO – DE DÍA" in portada and ">En desarrollo</h2>" in portada
         and "Lo que estoy escribiendo ahora. Abierto a productoras, fondos y coproducción." in portada)
    r.ok("catálogo: identidad de sección «proyectos»", 'id="desarrollo" data-identidad="proyectos"' in portada)
    grilla = re.findall(r'<li data-formato="[\w-]+"><article class="sv-tarjeta proy-tarjeta">.*?href="proyectos/([\w-]+)/"', bloque, re.S)
    r.ok("catálogo: grilla con todas las historias, en el orden editorial", grilla == historias, str(grilla))
    nums = re.findall(r'<p class="proy-num" aria-hidden="true">(\d+)</p>', bloque)
    r.ok("catálogo: numeración editorial 01… discreta (oculta a lectores de pantalla)", nums == [f"{i:02d}" for i in range(1, len(historias) + 1)], str(nums))
    r.ok("catálogo: conteo real de proyectos a partir de los datos", f"{len(historias)} proyectos en desarrollo" in plano)
    for s in historias:
        p = todos[s]
        ok = p["logline"] in plano and p["titulo"] in plano and p["formato_texto"] in plano and (p.get("genero") or "") in plano
        r.ok(f"catálogo {s}: título, formato, género y logline originales", ok)
    r.ok("catálogo: ningún porcentaje de avance", not re.search(r"\d+\s?%", plano))
    r.ok("catálogo: sin estado inventado (los datos no registran estados)",
         ("sv-estado" in bloque) == any(todos[s].get("estado") for s in historias))
    x = todos[universo]
    r.ok("catálogo: Xunniverse se conserva como universo compartido, aparte, con su presentación original",
         'class="proy-universo"' in bloque and f'href="proyectos/{universo}/"' in bloque and x["logline"] in plano and x["formato_texto"] in plano)
    # filtros
    formatos = {todos[s]["formato"] for s in historias}
    botones = re.findall(r'data-filtro="([\w-]+)" aria-pressed="(true|false)">[^<]*<span class="cuenta">(\d+)</span>', bloque)
    r.ok("filtros: «Todos» + solo los formatos que tienen proyectos (generados desde los datos)",
         [b[0] for b in botones] == ["todos"] + [k for k in ("largometraje", "cortometraje", "serie", "novela", "comic", "otros") if k in formatos],
         str([b[0] for b in botones]))
    r.ok("filtros: cuentas correctas",
         all(int(n) == (len(historias) if k == "todos" else sum(1 for s in historias if todos[s]["formato"] == k)) for k, _, n in botones))
    r.ok("filtros: componentes sv-filtro con aria-pressed, cuenta anunciada y restablecer",
         bloque.count('class="sv-filtro"') == len(botones) and 'role="status"' in bloque and 'id="proy-restablecer"' in bloque)
    # imágenes
    vers = re.findall(r"img/proyectos/concepto/([\w-]+)-concepto-(\d+)\.(jpg|webp)", bloque)
    r.ok("catálogo: todas las versiones referidas existen", all((RAIZ / f"img/proyectos/concepto/{s}-concepto-{w}.{x}").is_file() for s, w, x in vers))
    r.ok("catálogo: ninguna versión supera el original (1536 px)", all(int(w) <= 1536 for _, w, _ in vers))
    imgs = re.findall(r"<img [^>]*>", bloque)
    r.ok("catálogo: arte conceptual con dimensiones reservadas, carga diferida y alt objetivo",
         len(imgs) == len(historias) and all('width="1536" height="1024"' in i and 'loading="lazy"' in i and 'alt="Arte conceptual de ' in i for i in imgs))
    r.ok("catálogo: cada imagen rotulada «Arte conceptual» (no fotograma)", bloque.count('<figcaption class="proy-tipo">Arte conceptual</figcaption>') == len(historias))

    # ---- fichas
    for i, s in enumerate(orden):
        p = todos[s]
        t = (RAIZ / "proyectos" / s / "index.html").read_text(encoding="utf-8")
        pl = texto(t)
        r.ok(f"ficha {s}: título, formato, género y logline originales; colaboración original",
             p["logline"] in pl and p["titulo"] in pl and p["formato_texto"] in pl and (p.get("genero") or "") in pl
             and (p.get("colaboracion") or d["colaboracion_general"]) in pl)
        r.ok(f"ficha {s}: URL, canonical y Open Graph conservados",
             f'<link rel="canonical" href="https://gonzalopalomequemp.github.io/proyectos/{s}/">' in t
             and f'img/proyectos/og/{s}.jpg' in t)
        r.ok(f"ficha {s}: ubicación y regreso a Proyectos en desarrollo",
             "Volver a Proyectos en desarrollo" in t and 'href="../../#desarrollo"' in t)
        if p.get("portada"):
            r.ok(f"ficha {s}: arte conceptual protagonista, prioritario y ampliable en el visor",
                 f'data-grande="../../img/proyectos/concepto/{s}-concepto-1536.webp"' in t and 'fetchpriority="high"' in t
                 and 'id="visor"' in t and "Ampliar: arte conceptual" in t)
        else:
            r.ok(f"ficha {s}: sin imagen en los datos, no se inventa una", "proy-hero-imagen" not in t)
        m = re.search(r'href="mailto:([^"?]+)\?subject=([^"&]+)', t)
        r.ok(f"ficha {s}: «Conversar sobre este proyecto» abre el correo existente con el proyecto en el asunto",
             "Conversar sobre este proyecto" in t and m and m.group(1) == d["contacto"] and p["titulo"] in unquote(html.unescape(m.group(2))))
        ant, sig = orden[i - 1], orden[(i + 1) % len(orden)]
        r.ok(f"ficha {s}: anterior ({ant}), siguiente ({sig}) y regreso al catálogo",
             f'href="../{ant}/"' in t and f'href="../{sig}/"' in t and t.count('href="../../#desarrollo"') >= 2)
        vacios = [b for b in ("Sinopsis", "Premisa", "Visión del autor", "Referencias artísticas", "Galería conceptual", "Materiales disponibles")
                  if f">{b}<" in t and not (p.get({"Sinopsis": "sinopsis", "Premisa": "premisa", "Visión del autor": "vision_autor",
                                                    "Referencias artísticas": "referencias", "Galería conceptual": "galeria",
                                                    "Materiales disponibles": "descargables"}[b]))]
        r.ok(f"ficha {s}: no muestra bloques sin datos", not vacios, str(vacios))

    # ---- navegador
    axe = entorno.axe_js()
    base = entorno.base()
    with entorno.playwright()() as pw:
        b = pw.chromium.launch()
        for w in ANCHOS:
            for ruta in ("", "proyectos/pienso-en-ti/", "proyectos/xunniverse/"):
                pg = b.new_page(viewport={"width": w, "height": 900})
                errores = []
                pg.on("pageerror", lambda ex: errores.append(str(ex)))
                pg.goto(base + ruta, wait_until="networkidle")
                nombre = ruta or "portada (#desarrollo)"
                desborde = pg.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
                if axe and w in (390, 1440):
                    pg.evaluate("async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=300){scrollTo(0,y);await new Promise(r=>setTimeout(r,30))}scrollTo(0,0)}")
                    pg.wait_for_timeout(700)
                    pg.add_script_tag(content=axe)
                    sel = "'#desarrollo'" if not ruta else "document"
                    v = pg.evaluate(f"axe.run({sel},{{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length))")
                    r.ok(f"{nombre} {w}: axe sin violaciones WCAG 2.2 AA", not v, str(v))
                r.ok(f"{nombre} {w}: sin desborde horizontal y sin errores de JavaScript", not desborde and not errores, "; ".join(errores))
                if not ruta:
                    col = pg.evaluate("getComputedStyle(document.querySelector('.proy-grilla')).gridTemplateColumns.split(' ').length")
                    r.ok(f"catálogo {w}: {'dos columnas' if w >= 880 else 'una columna'}", col == (2 if w >= 880 else 1), str(col))
                    if w in (320, 1440):
                        r.ok(f"catálogo {w}: arte conceptual completo (object-fit: contain, 3:2), sin recorte",
                             pg.evaluate("[...document.querySelectorAll('.proy-imagen img')].every(i=>getComputedStyle(i).objectFit==='contain' && Math.abs(i.parentElement.closest('figure').getBoundingClientRect().width/i.parentElement.closest('figure').getBoundingClientRect().height-1.5)<0.02)"))
                        r.ok(f"catálogo {w}: filtros con tamaño táctil (≥ 44 px de alto)",
                             pg.evaluate("[...document.querySelectorAll('#proy-filtros .sv-filtro')].every(b=>b.getBoundingClientRect().height>=44)"))
                pg.close()

        # filtros con teclado: Tab hasta «Novela», Enter, cuenta y restablecer
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        errores = []
        pg.on("pageerror", lambda ex: errores.append(str(ex)))
        pg.goto(base, wait_until="networkidle")
        r.ok("filtros: visibles con JavaScript", pg.is_visible("#proy-filtros"))
        pg.focus('#proy-filtros button[data-filtro="todos"]')
        for _ in range(10):
            if pg.evaluate("document.activeElement.dataset.filtro") == "novela":
                break
            pg.keyboard.press("Tab")
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(200)
        vis = pg.evaluate("[...document.querySelectorAll('#proy-grilla > li')].filter(l=>!l.hidden).map(l=>l.querySelector('h3 a').textContent)")
        novelas = [todos[s]["titulo"] for s in historias if todos[s]["formato"] == "novela"]
        cuenta = pg.text_content("#proy-cuenta")
        r.ok("filtros: con teclado, «Novela» deja solo las novelas y anuncia la cuenta",
             vis == novelas and f"{len(novelas)} de {len(historias)}" in cuenta
             and pg.get_attribute('#proy-filtros button[data-filtro="novela"]', "aria-pressed") == "true", f"{vis} · {cuenta}")
        r.ok("filtros: aparece «Restablecer filtros»", pg.is_visible("#proy-restablecer"))
        pg.click("#proy-restablecer")
        pg.wait_for_timeout(200)
        r.ok("filtros: restablecer muestra todos, oculta el botón y devuelve el foco a «Todos»",
             pg.evaluate("[...document.querySelectorAll('#proy-grilla > li')].every(l=>!l.hidden)")
             and not pg.is_visible("#proy-restablecer") and pg.evaluate("document.activeElement.dataset.filtro") == "todos"
             and f"{len(historias)} de {len(historias)}" in pg.text_content("#proy-cuenta"))
        # foco visible en una tarjeta (el enlace del título cubre toda la tarjeta)
        pg.focus("#proy-grilla li:first-child h3 a")
        pg.keyboard.press("Shift+Tab")
        pg.keyboard.press("Tab")
        r.ok("tarjetas: foco visible con teclado en toda la tarjeta",
             pg.evaluate("getComputedStyle(document.querySelector('#proy-grilla li:first-child .sv-tarjeta')).outlineStyle") != "none")
        r.ok("filtros y tarjetas: sin errores de JavaScript", not errores, "; ".join(errores))
        pg.close()

        # visor del arte conceptual: teclado y Escape devuelve el foco
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        pg.goto(base + "proyectos/el-portal/", wait_until="networkidle")
        pg.focus(".galeria-concepto button")
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(300)
        abierto = pg.evaluate("document.getElementById('visor').open")
        cargada = pg.evaluate("document.getElementById('visor-img').getAttribute('src')")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        r.ok("visor: el arte conceptual se amplía con teclado (1536 px), Escape cierra y devuelve el foco",
             abierto and cargada.endswith("el-portal-concepto-1536.webp") and not pg.evaluate("document.getElementById('visor').open")
             and "arte conceptual" in (pg.evaluate("document.activeElement.getAttribute('aria-label')") or "").lower(), cargada)
        pg.close()

        # «reducir movimiento»
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg = ctx.new_page()
        pg.goto(base, wait_until="networkidle")
        r.ok("catálogo: con «reducir movimiento» el arte conceptual no se anima",
             pg.evaluate("[...document.querySelectorAll('.proy-imagen img')].every(i=>getComputedStyle(i).transitionDuration==='0s')"))
        ctx.close()
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
