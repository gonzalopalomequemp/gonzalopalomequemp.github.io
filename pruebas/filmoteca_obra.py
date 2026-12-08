#!/usr/bin/env python3
"""Filmoteca (fase 2D): catálogo «Obra realizada» de la portada y fichas obra/<corto>/.

Comprueba contra datos/cortos.json (la fuente de verdad):
- las cinco obras, la destacada y su fotograma, el orden editorial, el conteo real y la selección de fotogramas;
- premios, sinopsis, créditos, ficha técnica y afiches intactos (texto exacto de los datos);
- navegación anterior / siguiente y regreso a la filmoteca;
- galería y visor (afiche ampliable, teclado, Escape devuelve el foco), carga diferida y dimensiones reservadas;
- sin errores de JavaScript, sin desborde de 320 a 1440 px, axe sin violaciones, «reducir movimiento».

    python3 pruebas/filmoteca_obra.py
"""
import html
import json
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import entorno  # noqa: E402

RAIZ = AQUI.parent
ANCHOS = (320, 390, 768, 1024, 1440)


def texto(t):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))).strip()


def main():
    r = entorno.Resultado("filmoteca_obra")
    d = json.loads((RAIZ / "datos/cortos.json").read_text(encoding="utf-8"))
    cortos, orden = d["cortos"], d.get("orden_filmoteca") or d["orden"]
    destacado = [s for s in orden if cortos[s].get("destacado")]
    portada = (RAIZ / "index.html").read_text(encoding="utf-8")
    bloque = re.search(r"<!-- CATALOGO:INICIO.*?<!-- CATALOGO:FIN -->", portada, re.S).group(0)

    # ---- catálogo (HTML generado)
    r.ok("catálogo: exactamente una obra destacada en los datos y es Hojeos", destacado == ["hojeos"], str(destacado))
    enlaces = re.findall(r'href="obra/([\w-]+)/"', bloque)
    r.ok("catálogo: las cinco obras están enlazadas", set(enlaces) == set(orden), str(sorted(set(enlaces))))
    grilla = re.findall(r'<li><article class="sv-obra">.*?href="obra/([\w-]+)/"', bloque, re.S)
    r.ok("catálogo: grilla en el orden editorial y sin repetir la destacada",
         grilla == [s for s in orden if s not in destacado], str(grilla))
    r.ok("catálogo: conteo real de obras", f"{len(orden)} cortometrajes" in bloque)
    for s in orden:
        f = cortos[s]["fotograma_grilla"]["src"]
        r.ok(f"catálogo: {s} usa su fotograma_grilla ({Path(f).name})", f"img/obra/{Path(f).stem}-" in bloque)
    dest = re.search(r'<article class="filmo-destacada".*?</article>', bloque, re.S).group(0)
    h = cortos["hojeos"]
    faltan = [p["premio"] for p in h["premios"] if html.escape(p["premio"]) not in dest]
    r.ok("catálogo: la destacada muestra todos sus premios (incluido Fenacies de Oro 2021)", not faltan and "Fenacies de Oro" in dest, str(faltan))
    r.ok("catálogo: la destacada muestra la sinopsis original completa", html.escape(h["sinopsis"]) in dest)
    r.ok("catálogo: ningún fotograma ampliado por encima de su original",
         all(int(m) <= 1400 for m in re.findall(r"img/obra/[\w-]+-(\d+)\.(?:jpg|webp)", bloque)))

    # ---- fichas (HTML generado)
    for i, s in enumerate(orden):
        c = cortos[s]
        t = (RAIZ / "obra" / s / "index.html").read_text(encoding="utf-8")
        plano = texto(t)
        ok = (c["sinopsis"] in plano and all(x["nombre"] in plano and x["rol"] in plano for x in c["creditos"])
              and all(p["premio"] in plano and p["festival"] in plano for p in c["premios"]))
        r.ok(f"ficha {s}: sinopsis, créditos y premios intactos", ok)
        if c.get("afiche"):
            r.ok(f"ficha {s}: afiche original visible y ampliable con el visor",
                 f'data-grande="../../{c["afiche"]["src"]}"' in t and 'galeria-afiche' in t)
        else:
            r.ok(f"ficha {s}: sin afiche en los datos, no se inventa uno", "galeria-afiche" not in t)
        fot = [f["src"] for f in c["fotogramas"]]
        r.ok(f"ficha {s}: galería con sus {len(fot)} fotogramas originales y carga diferida",
             all(f'data-grande="../../{f}"' in t for f in fot) and t.count('loading="lazy"') >= len(fot))
        ant, sig = orden[i - 1], orden[(i + 1) % len(orden)]
        r.ok(f"ficha {s}: anterior ({ant}), siguiente ({sig}) y regreso a la filmoteca",
             f'href="../{ant}/"' in t and f'href="../{sig}/"' in t and 'href="../../#obra"' in t)
        r.ok(f"ficha {s}: sin reproducción automática", "autoplay" not in t)

    # ---- navegador
    axe = entorno.axe_js()
    base = entorno.base()
    with entorno.playwright()() as p:
        b = p.chromium.launch()
        for w in ANCHOS:
            for ruta in ("", "obra/hojeos/", "obra/gracias-luna/"):
                pg = b.new_page(viewport={"width": w, "height": 900})
                errores = []
                pg.on("pageerror", lambda ex: errores.append(str(ex)))
                pg.goto(base + ruta, wait_until="networkidle")
                nombre = ruta or "portada (#obra)"
                desborde = pg.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
                if axe and w in (390, 1440):
                    # las piezas aparecen al entrar en pantalla (js/portada.js): se recorre la página antes de medir
                    pg.evaluate("async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=300){scrollTo(0,y);await new Promise(r=>setTimeout(r,30))}scrollTo(0,0)}")
                    pg.wait_for_timeout(700)
                    pg.add_script_tag(content=axe)
                    sel = "'#obra'" if not ruta else "document"
                    v = pg.evaluate(f"axe.run({sel},{{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length))")
                    r.ok(f"{nombre} {w}: axe sin violaciones WCAG 2.2 AA", not v, str(v))
                r.ok(f"{nombre} {w}: sin desborde horizontal y sin errores de JavaScript", not desborde and not errores, "; ".join(errores))
                if not ruta and w in (390, 1440):
                    col = pg.evaluate("getComputedStyle(document.querySelector('.filmo-grilla')).gridTemplateColumns.split(' ').length")
                    r.ok(f"catálogo {w}: {'dos columnas' if w > 880 else 'una columna'}", col == (2 if w > 880 else 1), str(col))
                    marcos = pg.evaluate("[...document.querySelectorAll('#obra .sv-obra-imagen img')].every(i=>getComputedStyle(i).objectFit==='contain')")
                    r.ok(f"catálogo {w}: fotogramas completos (object-fit: contain), sin recorte", marcos)
                pg.close()
        # visor: afiche + fotogramas, teclado y Escape
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        pg.goto(base + "obra/disonancia/", wait_until="networkidle")
        pg.focus(".galeria-afiche button")
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(300)
        abierto = pg.evaluate("document.getElementById('visor').open")
        cont1 = pg.text_content("#visor-cont")
        pg.keyboard.press("ArrowRight")
        pg.wait_for_timeout(200)
        cont2 = pg.text_content("#visor-cont")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        r.ok("visor: el afiche se amplía con teclado, las flechas recorren afiche y fotogramas, Escape cierra y devuelve el foco",
             abierto and "1 de 5" in cont1 and "2 de 5" in cont2 and not pg.evaluate("document.getElementById('visor').open")
             and "afiche" in (pg.evaluate("document.activeElement.getAttribute('aria-label')") or "").lower(), f"{cont1} / {cont2}")
        pg.close()
        # «reducir movimiento»: sin transiciones en los fotogramas
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg = ctx.new_page()
        pg.goto(base, wait_until="networkidle")
        r.ok("catálogo: con «reducir movimiento» los fotogramas no se animan",
             pg.evaluate("[...document.querySelectorAll('#obra .sv-obra-imagen img')].every(i=>getComputedStyle(i).transitionDuration==='0s')"))
        ctx.close()
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
