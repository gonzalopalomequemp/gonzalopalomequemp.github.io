"""Consistencia entre las fuentes de datos, las páginas generadas y el sitemap.

    python3 pruebas/consistencia.py              # comprobaciones rápidas (segundos)
    python3 pruebas/consistencia.py --regenerar  # además regenera el sitio en una copia temporal
                                                 # y verifica que el resultado sea idéntico al repositorio

La regeneración detecta datos editados sin volver a generar, páginas generadas desactualizadas
o un generador que no es reproducible. No toca el repositorio: trabaja sobre una copia.
"""
import filecmp
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

RAIZ = entorno.RAIZ
sys.path.insert(0, str(RAIZ / "herramientas"))
CAMPOS_CANON = ("biografia", "descripcion", "poderes", "origen", "en_el_universo", "relaciones")
CAMPOS_HISTORIA = ("en_el_universo", "personajes", "lugares", "relaciones")


def leer_json(rel):
    return json.loads((RAIZ / rel).read_text(encoding="utf-8"))


def carpetas_con_pagina(rel):
    return {p.parent.name for p in (RAIZ / rel).glob("*/index.html")}


def robots(rel):
    t = (RAIZ / rel).read_text(encoding="utf-8")
    m = re.search(r'<meta name="robots" content="([^"]*)"', t)
    return (m.group(1) if m else ""), ('http-equiv="refresh"' in t)


def main():
    r = entorno.Resultado("consistencia")

    # --- cortos y proyectos
    cortos = set(leer_json("datos/cortos.json")["cortos"])
    r.ok("cada corto de datos/cortos.json tiene su página y no sobran páginas", cortos == carpetas_con_pagina("obra"),
         f"datos {sorted(cortos)} / páginas {sorted(carpetas_con_pagina('obra'))}")
    pj = leer_json("datos/proyectos.json")
    proyectos = set(pj["proyectos"])
    r.ok("cada proyecto de datos/proyectos.json tiene su página y no sobran páginas", proyectos == carpetas_con_pagina("proyectos"),
         f"datos {sorted(proyectos)} / páginas {sorted(carpetas_con_pagina('proyectos'))}")
    r.ok("el orden de proyectos incluye todos los proyectos", set(pj["orden"]) == proyectos)

    # --- Fuera de guion: descubrimientos.js → fuera-de-guion/datos.js → páginas de reseña
    from leer_descubrimientos import leer  # noqa: E402
    meses = leer(RAIZ / "descubrimientos.js")
    registros = [it for m in meses for it in m["items"]]
    con_texto = [it for it in registros if it.get("texto")]
    fdg = (RAIZ / "fuera-de-guion" / "datos.js").read_text(encoding="utf-8")
    datos = json.loads(fdg[fdg.index("{"):fdg.rstrip().rstrip(";").rindex("}") + 1])
    r.ok("fuera-de-guion/datos.js tiene los mismos registros que descubrimientos.js", len(datos["items"]) == len(registros),
         f"{len(datos['items'])} frente a {len(registros)}")
    resenas = carpetas_con_pagina("fuera-de-guion/resenas")
    slugs = {i["slug"] for i in datos["items"] if i["slug"]}
    r.ok("una página de reseña por cada registro con texto (y ninguna de más)", len(resenas) == len(con_texto) and slugs == resenas,
         f"{len(resenas)} páginas, {len(con_texto)} registros con texto")
    r.datos["fuera_de_guion"] = {"registros": len(registros), "con_resena": len(con_texto)}

    # --- Universo: fichas de datos/universo → páginas; noindex según contenido
    fichas_datos = {}
    for archivo, carpeta in (("personajes", "personajes"), ("lugares", "mundos"), ("historias", "historias")):
        fichas_datos[carpeta] = leer_json(f"datos/universo/{archivo}.json")["fichas"]
        paginas = carpetas_con_pagina(f"universo/{carpeta}")
        r.ok(f"universo/{carpeta}: una página por ficha de datos/universo/{archivo}.json",
             set(fichas_datos[carpeta]) == paginas, f"{len(fichas_datos[carpeta])} fichas / {len(paginas)} páginas")
    sin_indexar = indexadas = 0
    mal = []
    for carpeta, fichas in fichas_datos.items():
        for clave, f in fichas.items():
            sustancial = any(f.get(k) for k in (CAMPOS_HISTORIA if carpeta == "historias" else CAMPOS_CANON))
            rob, _ = robots(f"universo/{carpeta}/{clave}/index.html")
            if ("noindex" in rob) == sustancial:
                mal.append(f"{carpeta}/{clave}")
            sin_indexar += "noindex" in rob
            indexadas += "noindex" not in rob
    r.ok("las fichas sin contenido canónico tienen noindex y las completas no", not mal, str(mal[:5]))
    r.datos["universo"] = {"fichas_sin_indexar": sin_indexar, "fichas_indexadas": indexadas}

    # --- Laboratorio y Cuaderno
    lab = {h["slug"] for h in leer_json("datos/laboratorio.json")["herramientas"]}
    r.ok("una página por herramienta de datos/laboratorio.json", lab == carpetas_con_pagina("laboratorio"))
    import generar_cuaderno  # noqa: E402
    _, publicados, _, errores = generar_cuaderno.cargar(False)
    paginas_art = carpetas_con_pagina("cuaderno") - {"categoria"}
    slugs_art = {a["slug"] for a in publicados}
    r.ok("Cuaderno: una página por artículo publicado", slugs_art <= paginas_art, f"{len(slugs_art)} artículos / páginas {sorted(paginas_art)[:5]}")
    r.ok("Cuaderno: sin errores en los artículos", not errores, str(errores[:2]))
    r.datos["cuaderno"] = {"publicados": len(slugs_art)}

    # --- Sitemap frente a páginas
    urls = re.findall(r"<loc>(.*?)</loc>", (RAIZ / "sitemap.xml").read_text(encoding="utf-8"))
    r.ok("sitemap sin direcciones repetidas", len(urls) == len(set(urls)))
    inexistentes, con_noindex = [], []
    for u in urls:
        rel = u.replace(entorno.SITIO + "/", "")
        archivo = RAIZ / (rel + "index.html" if rel.endswith("/") or rel == "" else rel)
        if not archivo.exists():
            inexistentes.append(u)
            continue
        rob, redir = robots(archivo.relative_to(RAIZ).as_posix())
        if "noindex" in rob or redir:
            con_noindex.append(u)
    r.ok("cada dirección del sitemap existe", not inexistentes, str(inexistentes[:3]))
    r.ok("el sitemap no incluye páginas con noindex ni redirecciones", not con_noindex, str(con_noindex[:3]))
    faltan = []
    for rel in entorno.paginas_html():
        rob, redir = robots(rel)
        if "noindex" in rob or redir:
            continue
        url = f"{entorno.SITIO}/{rel[:-len('index.html')]}"
        if url not in urls:
            faltan.append(url)
    r.ok("toda página indexable está en el sitemap", not faltan, str(faltan[:3]))
    r.datos["sitemap"] = {"direcciones": len(urls)}

    # --- Protección de ediciones manuales
    import proteccion  # noqa: E402
    editados = proteccion.verificar()
    r.ok("ningún archivo generado fue editado a mano desde la última generación", not editados, str(editados[:5]))

    # --- Regeneración reproducible (opcional)
    if "--regenerar" in sys.argv:
        tmp = Path(tempfile.mkdtemp(prefix="sitio-"))
        copia = tmp / "sitio"
        shutil.copytree(RAIZ, copia, ignore=shutil.ignore_patterns(".git", "node_modules", "resultados", "__pycache__",
                                                                   "cuaderno-vista-previa", "ediciones-manuales-respaldo"))
        res = subprocess.run([sys.executable, "herramientas/generar_sitio.py"], cwd=copia, capture_output=True, text=True)
        r.ok("generar_sitio.py termina sin errores en una copia", res.returncode == 0, (res.stdout + res.stderr)[-400:])
        distintos = []
        for p in copia.rglob("*"):
            if p.is_file() and "__pycache__" not in p.parts:
                orig = RAIZ / p.relative_to(copia)
                if not orig.exists() or not filecmp.cmp(p, orig, shallow=False):
                    distintos.append(p.relative_to(copia).as_posix())
        r.ok("regenerar produce exactamente los archivos del repositorio (todo está al día)", not distintos,
             f"{len(distintos)} distintos: {distintos[:5]}")
        shutil.rmtree(tmp, ignore_errors=True)
    else:
        r.aviso("regeneración reproducible", "no se pidió (usá --regenerar)")
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
