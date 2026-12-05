#!/usr/bin/env python3
"""Arma la sección «Laboratorio creativo» (laboratorio/) desde datos/laboratorio.json.

Uso (desde la raíz):  python3 herramientas/generar_laboratorio.py   (también lo ejecuta generar_sitio.py)

Páginas:
    laboratorio/              presentación de las herramientas
    laboratorio/ideas/        generador de ideas narrativas      (js/lab-ideas.js)
    laboratorio/personajes/   constructor de personajes          (js/lab-personajes.js)
    laboratorio/escaleta/     organizador de escaletas           (js/lab-escaleta.js)

Las herramientas funcionan solo en el navegador: guardan en localStorage (js/laboratorio.js)
y exportan a TXT o JSON. No hay servidor ni servicios externos.
Solo usa la biblioteca estándar de Python.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import AUTOR, OG_POR_DEFECTO, RAIZ, SITIO, cabecera, cabeza_comun, e, pie, version  # noqa: E402

CARPETA = "laboratorio"


def cargar():
    return json.loads((RAIZ / "datos" / "laboratorio.json").read_text(encoding="utf-8"))


def imagen_og():
    ruta = "img/laboratorio/og.jpg"
    alt = "Laboratorio creativo de Gonzalo Palomeque"
    if not (RAIZ / ruta).exists():
        try:
            from PIL import Image, ImageDraw, ImageFont
            f = RAIZ / "herramientas/fuentes"
            negra = ImageFont.truetype(str(f / "Montserrat-Variable.ttf"), 118)
            negra.set_variation_by_name("Black")
            guion = ImageFont.truetype(str(f / "CourierPrime-Bold.ttf"), 28)
        except (ImportError, OSError):
            o = OG_POR_DEFECTO
            return o["src"], o["ancho"], o["alto"], o["alt"]
        img = Image.new("RGB", (1200, 630), (0, 0, 0))
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, 1200, 14), fill=(215, 40, 31))
        d.text((72, 92), "INT. TALLER – DE NOCHE", font=guion, fill=(239, 91, 79))
        d.text((66, 150), "LABORATORIO", font=negra, fill=(241, 238, 232))
        d.text((66, 280), "CREATIVO", font=negra, fill=(241, 238, 232))
        d.line((72, 450, 560, 450), fill=(215, 40, 31), width=3)
        d.text((72, 480), "Ideas · Personajes · Escaletas", font=guion, fill=(241, 238, 232))
        d.text((72, 530), "GONZALO PALOMEQUE", font=guion, fill=(162, 157, 150))
        (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
        img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
        print("  creada", ruta)
    return ruta, 1200, 630, alt


def cabeza(titulo, desc, url, base, ver, og, ld):
    src, an, al, alt = og
    ld_txt = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="{AUTOR}">
<meta name="theme-color" content="#000000">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{AUTOR}">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITIO}/{src}">
<meta property="og:image:width" content="{an}">
<meta property="og:image:height" content="{al}">
<meta property="og:image:alt" content="{e(alt)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{ld_txt}
</script>
{cabeza_comun(base, ["laboratorio.css"], ver)}
</head>
<body>
{cabecera(base, "laboratorio")}"""


def aviso(d):
    return f"""<aside class="lab-aviso" aria-label="Dónde se guardan tus datos">
  <p><b>Se guarda en tu dispositivo.</b> {e(d['aviso_datos'].split('. ', 1)[1] if '. ' in d['aviso_datos'] else d['aviso_datos'])}</p>
  <p class="lab-aviso-estado" id="lab-almacen" role="status"></p>
</aside>"""


def cab_pagina(d, base, titulo, intro, rotulo, volver=True):
    v = f'<p class="volver"><a href="../">← {e(d["nombre"])}</a></p>' if volver else ""
    return f"""<header class="envoltura lab-cab">
  {v}
  <p class="slug">{e(rotulo)}</p>
  <h1 class="titulo">{e(titulo)}</h1>
  <p class="intro junta">{e(intro)}</p>
</header>"""


def exportar_html(nombre):
    """Botones para exportar e importar (los atiende js/laboratorio.js)."""
    return f"""<div class="lab-export" role="group" aria-label="Exportar e importar">
      <button class="boton linea chico" type="button" data-exportar="txt">Exportar TXT</button>
      <button class="boton linea chico" type="button" data-exportar="json">Exportar JSON</button>
      <button class="boton linea chico" type="button" data-elegir-archivo>Importar JSON</button>
      <input type="file" accept=".json,application/json" data-importar hidden>
      <span class="estado" data-estado-export role="status" aria-live="polite"></span>
    </div>"""


def ld_app(nombre, desc, url):
    return {"@context": "https://schema.org", "@type": "WebApplication", "name": nombre, "description": desc, "url": url,
            "applicationCategory": "DesignApplication", "operatingSystem": "Cualquiera (navegador web)",
            "inLanguage": "es", "isAccessibleForFree": True, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "UYU"},
            "author": {"@type": "Person", "name": AUTOR, "url": f"{SITIO}/"}}


def pagina_portada(d, ver, og):
    base = "../"
    url = f"{SITIO}/{CARPETA}/"
    tarjetas = "".join(f"""
    <li><article class="lab-tarjeta">
      <p class="lab-num">{e(h['rotulo'])}</p>
      <h2><a href="{h['slug']}/">{e(h['nombre'])}</a></h2>
      <p>{e(h['resumen'])}</p>
    </article></li>""" for h in d["herramientas"])
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": d["nombre"], "url": url, "inLanguage": "es",
          "description": d["intro"], "hasPart": [ld_app(h["nombre"], h["resumen"], f"{url}{h['slug']}/") for h in d["herramientas"]]}
    return f"""{cabeza(f"{d['nombre']} · {AUTOR}", d['intro'], url, base, ver, og, ld)}
<main id="contenido" tabindex="-1">
{cab_pagina(d, base, d['nombre'], d['intro'], d['rotulo'], volver=False)}
<section class="envoltura lab-portada" aria-label="Herramientas">
  <ol class="lab-tarjetas">{tarjetas}
  </ol>
  {aviso(d)}
</section>
</main>
{pie(base, ver)}
<script src="{base}js/laboratorio.js?v={ver}" defer></script>
</body>
</html>
"""


def pagina_ideas(d, ver, og):
    base = "../../"
    h = d["herramientas"][0]
    url = f"{SITIO}/{CARPETA}/ideas/"
    slots = [("genero", "Género", "generos"), ("protagonista", "Protagonista", "protagonistas"),
             ("objetivo", "Quiere…", "objetivos"), ("conflicto", "Pero…", "conflictos")]
    campos = "".join(f"""
      <div class="lab-slot">
        <label for="i-{k}">{t}</label>
        <input id="i-{k}" name="{k}" list="l-{k}" autocomplete="off" spellcheck="true">
        <datalist id="l-{k}">{"".join(f'<option value="{e(x)}">' for x in d["ideas"][lista])}</datalist>
        <div class="lab-slot-acc">
          <button type="button" class="lab-mini" data-otra="{k}">Otra<span class="sr"> opción de {t.lower().strip("…")}</span></button>
          <button type="button" class="lab-mini" data-fijar="{k}" aria-pressed="false">Fijar<span class="sr"> {t.lower().strip("…")}</span></button>
        </div>
      </div>""" for k, t, lista in slots)
    listas = json.dumps(d["ideas"], ensure_ascii=False).replace("</", "<\\/")
    return f"""{cabeza(f"{h['nombre']} · {d['nombre']}", h['resumen'], url, base, ver, og, ld_app(h['nombre'], h['resumen'], url))}
<main id="contenido" tabindex="-1">
{cab_pagina(d, base, h['nombre'], h['resumen'], h['rotulo'])}
<div class="envoltura lab-herr">
  <noscript><p class="lab-aviso">Esta herramienta necesita JavaScript.</p></noscript>
  <form class="lab-ideas" id="ideas-form">
    <fieldset class="lab-slots"><legend>Ingredientes</legend>
      <p class="lab-ayuda">Escribí lo que quieras en cada campo o elegí de la lista. «Fijar» conserva ese ingrediente cuando generás otra idea.</p>{campos}
    </fieldset>
    <p class="acciones"><button class="boton" type="submit">Generar idea</button></p>
  </form>
  <section class="lab-hoja" aria-labelledby="idea-t">
    <h2 class="lab-rot" id="idea-t">Idea</h2>
    <label class="sr" for="idea-txt">Texto de la idea (podés editarlo antes de guardarlo)</label>
    <textarea id="idea-txt" rows="4" placeholder="Tocá «Generar idea» o escribí la tuya."></textarea>
    <p class="acciones"><button class="boton" type="button" id="idea-guardar">Guardar en mis ideas</button> <button class="boton linea" type="button" id="idea-copiar">Copiar</button> <span class="estado" id="idea-estado" role="status" aria-live="polite"></span></p>
  </section>
  <section class="lab-guardadas" aria-labelledby="mis-t">
    <h2 class="bloque-t" id="mis-t">Mis ideas guardadas</h2>
    <ol class="lab-lista-ideas" id="ideas-lista"></ol>
    <p class="lab-vacio" id="ideas-vacio">Todavía no guardaste ninguna idea.</p>
    {exportar_html("ideas")}
  </section>
  {aviso(d)}
</div>
</main>
{pie(base, ver)}
<script type="application/json" id="lab-listas">{listas}</script>
<script src="{base}js/laboratorio.js?v={ver}" defer></script>
<script src="{base}js/lab-ideas.js?v={ver}" defer></script>
</body>
</html>
"""


def pagina_personajes(d, ver, og):
    base = "../../"
    h = d["herramientas"][1]
    url = f"{SITIO}/{CARPETA}/personajes/"
    # (campo, etiqueta, ayuda, tipo)
    campos = [
        ("nombre", "Nombre", "Cómo lo llaman los demás. Puede ser provisorio.", "input"),
        ("rol", "Rol en la historia", "", "rol"),
        ("descripcion", "En una línea", "Quién es, dicho como lo diría alguien que lo conoce.", "input"),
        ("objetivo", "Qué quiere (objetivo)", "Lo que persigue de forma visible. Algo que se pueda filmar.", "textarea"),
        ("necesidad", "Qué necesita", "Lo que de verdad le falta, aunque no lo sepa.", "textarea"),
        ("motivaciones", "Motivaciones", "Por qué quiere lo que quiere. Una por línea.", "lista"),
        ("contradicciones", "Contradicciones", "Lo que dice frente a lo que hace; lo que defiende frente a lo que desea. Una por línea.", "lista"),
        ("miedo", "Miedo o herida", "Lo que evita a toda costa, o lo que le pasó y todavía pesa.", "textarea"),
        ("inicio", "Al principio", "Cómo está y qué cree cuando empieza la historia.", "textarea"),
        ("quiebre", "Punto de quiebre", "El momento en que ya no puede seguir igual.", "textarea"),
        ("final", "Al final", "Cómo termina: qué ganó, qué perdió, qué entendió (o no).", "textarea"),
        ("notas", "Notas", "Voz, gestos, objetos, referencias.", "textarea"),
    ]
    roles = ["Protagonista", "Antagonista", "Aliado o aliada", "Mentor o mentora", "Interés amoroso", "Secundario", "Otro"]
    filas = []
    for k, t, ayuda, tipo in campos:
        aria = f' aria-describedby="a-{k}"' if ayuda else ""
        ay = f'<p class="lab-ayuda" id="a-{k}">{e(ayuda)}</p>' if ayuda else ""
        if tipo == "input":
            ctl = f'<input id="p-{k}" name="{k}" autocomplete="off"{aria}>'
        elif tipo == "rol":
            ctl = f'<select id="p-{k}" name="{k}"><option value="">Sin definir</option>' + "".join(f"<option>{r}</option>" for r in roles) + "</select>"
        else:
            filas_n = 4 if tipo == "lista" else 3
            ctl = f'<textarea id="p-{k}" name="{k}" rows="{filas_n}"{aria}></textarea>'
        grupo = {"inicio": "evo", "quiebre": "evo", "final": "evo"}.get(k, "")
        filas.append((grupo, f'<div class="lab-campo"><label for="p-{k}">{t}</label>{ay}{ctl}</div>'))
    normales = "".join(f for g, f in filas if not g)
    evolucion = "".join(f for g, f in filas if g == "evo")
    return f"""{cabeza(f"{h['nombre']} · {d['nombre']}", h['resumen'], url, base, ver, og, ld_app(h['nombre'], h['resumen'], url))}
<main id="contenido" tabindex="-1">
{cab_pagina(d, base, h['nombre'], h['resumen'], h['rotulo'])}
<div class="envoltura lab-herr lab-dos">
  <noscript><p class="lab-aviso">Esta herramienta necesita JavaScript.</p></noscript>
  <nav class="lab-lateral" aria-labelledby="pj-t">
    <h2 class="bloque-t" id="pj-t">Tus personajes</h2>
    <ul class="lab-elenco" id="pj-lista"></ul>
    <p class="acciones"><button class="boton chico" type="button" id="pj-nuevo">Nuevo personaje</button></p>
    {exportar_html("personajes")}
  </nav>
  <form class="lab-ficha" id="pj-form" aria-labelledby="pj-form-t">
    <div class="lab-ficha-cab">
      <h2 class="lab-rot" id="pj-form-t">Ficha</h2>
      <span class="estado" id="pj-estado" role="status" aria-live="polite"></span>
    </div>
    {normales}
    <fieldset class="lab-evolucion"><legend>Evolución</legend>{evolucion}</fieldset>
    <p class="acciones"><button class="boton linea chico" type="button" id="pj-duplicar">Duplicar</button> <button class="boton linea chico lab-peligro" type="button" id="pj-borrar">Eliminar este personaje</button></p>
  </form>
</div>
<div class="envoltura">{aviso(d)}</div>
</main>
{pie(base, ver)}
<script src="{base}js/laboratorio.js?v={ver}" defer></script>
<script src="{base}js/lab-personajes.js?v={ver}" defer></script>
</body>
</html>
"""


def pagina_escaleta(d, ver, og):
    base = "../../"
    h = d["herramientas"][2]
    url = f"{SITIO}/{CARPETA}/escaleta/"
    return f"""{cabeza(f"{h['nombre']} · {d['nombre']}", h['resumen'], url, base, ver, og, ld_app(h['nombre'], h['resumen'], url))}
<main id="contenido" tabindex="-1">
{cab_pagina(d, base, h['nombre'], h['resumen'], h['rotulo'])}
<div class="envoltura lab-herr">
  <noscript><p class="lab-aviso">Esta herramienta necesita JavaScript.</p></noscript>
  <div class="lab-proyecto">
    <div class="lab-campo"><label for="esc-sel">Escaleta</label><select id="esc-sel"></select></div>
    <div class="lab-campo"><label for="esc-titulo">Título</label><input id="esc-titulo" autocomplete="off"></div>
    <p class="acciones"><button class="boton linea chico" type="button" id="esc-nueva">Nueva escaleta</button> <button class="boton linea chico lab-peligro" type="button" id="esc-borrar">Eliminar escaleta</button></p>
  </div>
  <p class="lab-resumen" id="esc-resumen" role="status" aria-live="polite"></p>
  <ol class="lab-escenas" id="esc-lista" aria-label="Escenas"></ol>
  <p class="lab-vacio" id="esc-vacio">Todavía no hay escenas. Agregá la primera abajo.</p>
  <form class="lab-hoja lab-nueva" id="esc-form" aria-labelledby="esc-form-t">
    <h2 class="lab-rot" id="esc-form-t">Nueva escena</h2>
    <div class="lab-encabezado">
      <div class="lab-campo"><label for="n-tipo">Tipo</label><select id="n-tipo" name="tipo"><option>INT.</option><option>EXT.</option><option>INT./EXT.</option></select></div>
      <div class="lab-campo lab-crece"><label for="n-lugar">Lugar</label><input id="n-lugar" name="lugar" autocomplete="off" placeholder="COCINA DE LA CASA DE ANA"></div>
      <div class="lab-campo"><label for="n-momento">Momento</label><input id="n-momento" name="momento" list="momentos" autocomplete="off" placeholder="NOCHE"><datalist id="momentos"><option value="DÍA"><option value="NOCHE"><option value="AMANECER"><option value="ATARDECER"><option value="CONTINUO"><option value="MÁS TARDE"></datalist></div>
    </div>
    <div class="lab-campo"><label for="n-resumen">Qué pasa</label><textarea id="n-resumen" name="resumen" rows="3"></textarea></div>
    <div class="lab-campo"><label for="n-personajes">Personajes</label><input id="n-personajes" name="personajes" autocomplete="off" placeholder="ANA, MARCOS"></div>
    <div class="lab-dos-campos">
      <div class="lab-campo"><label for="n-duracion">Duración estimada (minutos)</label><input id="n-duracion" name="duracion" type="number" min="0" step="0.5" inputmode="decimal"></div>
      <div class="lab-campo"><label for="n-estado">Estado</label><select id="n-estado" name="estado"><option>Idea</option><option>Escrita</option><option>Revisada</option></select></div>
    </div>
    <div class="lab-campo"><label for="n-notas">Notas</label><textarea id="n-notas" name="notas" rows="2"></textarea></div>
    <p class="acciones"><button class="boton" type="submit">Agregar escena</button></p>
  </form>
  <section aria-labelledby="exp-t"><h2 class="sr" id="exp-t">Exportar e importar</h2>{exportar_html("escaleta")}</section>
  {aviso(d)}
</div>
</main>
{pie(base, ver)}
<script src="{base}js/laboratorio.js?v={ver}" defer></script>
<script src="{base}js/lab-escaleta.js?v={ver}" defer></script>
</body>
</html>
"""


def main():
    d = cargar()
    ver = version("datos/laboratorio.json", "css/variables.css", "css/base.css", "css/componentes.css",
                  "css/laboratorio.css", "js/comun.js", "js/laboratorio.js", "js/lab-ideas.js",
                  "js/lab-personajes.js", "js/lab-escaleta.js")
    og = imagen_og()
    for ruta, html in (("index.html", pagina_portada(d, ver, og)), ("ideas/index.html", pagina_ideas(d, ver, og)),
                       ("personajes/index.html", pagina_personajes(d, ver, og)), ("escaleta/index.html", pagina_escaleta(d, ver, og))):
        destino = RAIZ / CARPETA / ruta
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(html, encoding="utf-8")
    print(f"escrito {CARPETA}/: portada y {len(d['herramientas'])} herramientas")


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
