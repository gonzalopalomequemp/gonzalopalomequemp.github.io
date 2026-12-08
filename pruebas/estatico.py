"""Auditoría estática de todas las páginas HTML: enlaces internos, metadatos, encabezados, imágenes, JSON-LD,
sitemap e instrucciones internas visibles al público. No necesita navegador.

    python3 pruebas/estatico.py
"""
import html as H
import json
import os
import re
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

RAIZ = entorno.RAIZ
SITIO = entorno.SITIO
EXCLUIR = entorno.FUERA
# Excepción conocida: la aplicación del juego no se modifica sin autorización (regla permanente)
EXCEPCIONES = {"xunniverse/index.html"}
INSTRUCCIONES = re.compile(r"(datos/[\w/.-]+\.(json|js)\b|herramientas/|generar_\w+\.py|_instrucciones|completá «|Cuando cargues)", re.I)


class Pagina(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.title = None; s._t = False; s.meta = {}; s.links = []; s.canon = None; s.icon = False
        s.ld = []; s._ld = False; s._buf = ""; s.h = []; s.imgs = []; s.a = []; s.ids = set(); s.lang = None
        s.robots = ""; s._h = None; s.hb = ""; s.scripts = []; s.main = 0; s.skip = False; s.viewport = False; s.pic = 0

    def handle_starttag(s, tag, at):
        a = dict(at)
        if "id" in a: s.ids.add(a["id"])
        if tag == "html": s.lang = a.get("lang")
        if tag == "title": s._t = True; s.title = ""
        if tag == "meta":
            k = a.get("property") or a.get("name")
            if k: s.meta.setdefault(k, []).append(a.get("content", ""))
            if k == "robots": s.robots = a.get("content", "")
            if k == "viewport": s.viewport = True
        if tag == "link":
            rel = (a.get("rel") or "").lower()
            if rel == "canonical": s.canon = a.get("href")
            if "icon" in rel: s.icon = True
            s.links.append(a.get("href"))
        if tag == "script":
            if a.get("type") == "application/ld+json": s._ld = True; s._buf = ""
            elif a.get("src"): s.scripts.append((a.get("src"), "defer" in a or "async" in a or a.get("type") == "module"))
        if re.fullmatch(r"h[1-6]", tag): s._h = int(tag[1]); s.hb = ""
        if tag == "picture": s.pic += 1
        if tag == "img": a["_pic"] = s.pic > 0; s.imgs.append(a)
        if tag == "a" and a.get("href") is not None:
            s.a.append(a.get("href"))
            if a.get("href") == "#contenido": s.skip = True
        if tag == "main": s.main += 1

    def handle_endtag(s, tag):
        if tag == "picture": s.pic -= 1
        if tag == "title": s._t = False
        if tag == "script" and s._ld: s._ld = False; s.ld.append(s._buf)
        if s._h and tag == f"h{s._h}": s.h.append((s._h, s.hb.strip())); s._h = None

    def handle_data(s, d):
        if s._t: s.title += d
        if s._ld: s._buf += d
        if s._h: s.hb += d


def tipos_ld(txt):
    try:
        d = json.loads(txt)
    except Exception as ex:  # noqa: BLE001
        return ["JSON-INVALIDO: " + str(ex)[:60]]
    out = []
    def rec(x):
        if isinstance(x, dict):
            t = x.get("@type")
            if t: out.extend(t if isinstance(t, list) else [t])
            for v in x.values(): rec(v)
        elif isinstance(x, list):
            for v in x: rec(v)
    rec(d)
    return out


def url_de(rel):
    return f"{SITIO}/" + (rel[:-10] if rel.endswith("index.html") else rel)


def resolver(desde, href):
    """(archivo relativo, ancla), ('EXT', url), ('FUERA', href) o None si no aplica."""
    if not href or href.startswith(("mailto:", "tel:", "javascript:", "data:")): return None
    u = urlparse(href)
    if u.scheme in ("http", "https"):
        if u.netloc != "gonzalopalomequemp.github.io": return ("EXT", href)
    elif not u.path:
        return (desde, u.fragment)
    path = u.path
    destino = (RAIZ / unquote(path.lstrip("/"))) if path.startswith("/") else ((RAIZ / desde).parent / unquote(path))
    destino = Path(os.path.normpath(destino))
    if destino.is_dir() or path.endswith("/"):
        destino = destino / "index.html"
    try:
        return (destino.relative_to(RAIZ).as_posix(), u.fragment)
    except ValueError:
        return ("FUERA", href)


def analizar():
    paginas = sorted(p for p in RAIZ.rglob("*.html") if not (set(p.relative_to(RAIZ).parts) & EXCLUIR))
    res, textos = {}, {}
    for p in paginas:
        rel = p.relative_to(RAIZ).as_posix()
        textos[rel] = p.read_text(encoding="utf-8", errors="replace")
        x = Pagina(); x.feed(textos[rel]); res[rel] = x
    problemas = defaultdict(list)
    titulos, descs, externos, rotos = Counter(), Counter(), Counter(), []
    for rel, x in res.items():
        no_index = "noindex" in x.robots
        redir = 'http-equiv="refresh"' in textos[rel]
        if not x.title: problemas["sin <title>"].append(rel)
        elif not no_index and not redir: titulos[x.title.strip()] += 1
        d = (x.meta.get("description") or [""])[0]
        if not redir and not d: problemas["sin meta description"].append(rel)
        elif not no_index and d: descs[d] += 1
        if d and (len(d) > 170 or len(d) < 50): problemas["description fuera de 50–170 caracteres"].append(f"{rel} ({len(d)})")
        if x.title and len(x.title) > 70: problemas["title de más de 70 caracteres"].append(f"{rel} ({len(x.title)})")
        if not redir and rel != "404.html":
            if not x.canon: problemas["sin canonical"].append(rel)
            elif not no_index and x.canon != url_de(rel) and not rel.startswith("xunniverse/reglas"):
                problemas["canonical distinto de su URL"].append(f"{rel} → {x.canon}")
            for k in ("og:title", "og:image"):
                if k not in x.meta: problemas[f"sin {k}"].append(rel)
            if not x.lang: problemas["sin lang"].append(rel)
            if not x.viewport: problemas["sin viewport"].append(rel)
            if not x.skip: problemas["sin enlace para saltar al contenido"].append(rel)
            if x.main != 1: problemas["no tiene exactamente un <main>"].append(rel)
            if len([h for h in x.h if h[0] == 1]) != 1: problemas["no tiene exactamente un h1"].append(rel)
            prev = 0
            for lvl, t in x.h:
                if prev and lvl > prev + 1:
                    problemas["salto en la jerarquía de encabezados"].append(f"{rel}: h{prev}→h{lvl} «{t[:40]}»"); break
                prev = lvl
            for t in x.ld:
                for ty in tipos_ld(t):
                    if ty.startswith("JSON-INVALIDO"): problemas["JSON-LD inválido"].append(f"{rel}: {ty}")
        for im in x.imgs:
            src = im.get("src", "")
            if "alt" not in im: problemas["img sin alt"].append(f"{rel}: {src}")
            if src and not (im.get("width") and im.get("height")): problemas["img sin width/height"].append(f"{rel}: {src}")
            r = resolver(rel, src)
            if r and r[0] not in ("EXT", "FUERA") and not (RAIZ / r[0]).exists(): rotos.append((rel, src, "imagen no existe"))
        for s, diferido in x.scripts:
            if not diferido: problemas["script sin defer/async (bloquea render)"].append(f"{rel}: {s}")
        for href in x.a + [l for l in x.links if l]:
            r = resolver(rel, href)
            if not r: continue
            if r[0] == "EXT": externos[r[1]] += 1; continue
            if r[0] == "FUERA": rotos.append((rel, href, "fuera de la raíz")); continue
            destino, ancla = r
            if destino not in res and not (RAIZ / destino).exists():
                rotos.append((rel, href, "no existe")); continue
            if ancla and destino in res and ancla not in res[destino].ids and not ancla.startswith(("!", "/")):
                rotos.append((rel, href, f"ancla #{ancla} no existe"))
    sm = (RAIZ / "sitemap.xml").read_text(encoding="utf-8") if (RAIZ / "sitemap.xml").exists() else ""
    urls_sm = set(re.findall(r"<loc>(.*?)</loc>", sm))
    indexables = set()
    for rel, x in res.items():
        if "noindex" in x.robots or 'http-equiv="refresh"' in textos[rel] or rel == "404.html": continue
        if rel.startswith("xunniverse/") and rel not in ("xunniverse/index.html", "xunniverse/reglas.html"): continue
        indexables.add(url_de(rel))
    return {"paginas": len(res), "problemas": dict(sorted(problemas.items())),
            "titulos_duplicados": {t: n for t, n in titulos.items() if n > 1},
            "descripciones_duplicadas": {t[:80]: n for t, n in descs.items() if n > 1},
            "enlaces_rotos": rotos, "externos": sorted(externos), "sitemap_urls": len(urls_sm),
            "sitemap_faltan": sorted(indexables - urls_sm), "sitemap_sobran": sorted(urls_sm - indexables),
            "robots": (RAIZ / "robots.txt").read_text() if (RAIZ / "robots.txt").exists() else "",
            "existe_404": (RAIZ / "404.html").exists()}


def instrucciones_visibles():
    """Texto visible (sin scripts, estilos ni comentarios) que menciona archivos o pasos internos del sitio."""
    hallados = []
    for p in RAIZ.rglob("*.html"):
        if set(p.relative_to(RAIZ).parts) & EXCLUIR:
            continue
        t = p.read_text(encoding="utf-8", errors="ignore")
        t = re.sub(r"<(script|style)\b.*?</\1>", "", t, flags=re.S | re.I)
        t = re.sub(r"<!--.*?-->", "", t, flags=re.S)
        t = H.unescape(re.sub(r"<[^>]+>", " ", t))
        for m in INSTRUCCIONES.finditer(t):
            hallados.append(f"{p.relative_to(RAIZ).as_posix()}: …{t[max(0, m.start() - 40):m.end() + 20].strip()}…")
    return hallados


def main():
    r = entorno.Resultado("estatico")
    out = analizar()
    r.datos = {k: v for k, v in out.items() if k != "problemas"}
    r.datos["problemas"] = {k: v[:20] for k, v in out["problemas"].items()}
    pr = out["problemas"]

    def sin(clave):
        lista = [x for x in pr.get(clave, []) if re.split(r"[ :]", x)[0] not in EXCEPCIONES]
        r.ok(f"ninguna página: {clave}", not lista, f"{len(lista)}: {lista[:3]}")
    r.ok("0 enlaces internos rotos (incluye anclas e imágenes)", not out["enlaces_rotos"], str(out["enlaces_rotos"][:3]))
    r.ok("sitemap: no falta ninguna página indexable", not out["sitemap_faltan"], str(out["sitemap_faltan"][:3]))
    r.ok("sitemap: no incluye páginas inexistentes, noindex ni redirecciones", not out["sitemap_sobran"], str(out["sitemap_sobran"][:3]))
    r.ok("robots.txt declara el sitemap", "Sitemap:" in out["robots"])
    r.ok("404.html existe", out["existe_404"])
    r.ok("sin títulos duplicados entre páginas indexables", not out["titulos_duplicados"], str(list(out["titulos_duplicados"])[:3]))
    r.ok("sin descripciones duplicadas entre páginas indexables", not out["descripciones_duplicadas"], str(list(out["descripciones_duplicadas"])[:3]))
    for clave in ("sin <title>", "sin meta description", "sin canonical", "canonical distinto de su URL", "sin og:title", "sin og:image",
                  "sin lang", "sin viewport", "no tiene exactamente un h1", "JSON-LD inválido", "img sin alt", "img sin width/height",
                  "sin enlace para saltar al contenido", "no tiene exactamente un <main>"):
        sin(clave)
    for clave in ("title de más de 70 caracteres", "description fuera de 50–170 caracteres", "salto en la jerarquía de encabezados",
                  "script sin defer/async (bloquea render)"):
        if pr.get(clave):
            r.observacion(f"recomendación: {clave}", f"{len(pr[clave])}: {pr[clave][:3]}")
    for e in EXCEPCIONES:
        r.observacion(f"excepción conocida: {e}", "aplicación del juego sin <main> ni enlace de salto (no se modifica sin autorización)")
    # Guía del sistema visual (docs/design-system/): interna, fuera de la navegación, del sitemap y de los buscadores
    guia = RAIZ / "docs" / "design-system" / "index.html"
    if guia.exists():
        g = guia.read_text(encoding="utf-8")
        r.ok("guía del sistema visual: lleva noindex", re.search(r'<meta name="robots" content="[^"]*noindex', g))
        r.ok("guía del sistema visual: no está en el sitemap", "docs/" not in (RAIZ / "sitemap.xml").read_text(encoding="utf-8"))
        enlazan = [p.relative_to(RAIZ).as_posix() for p in RAIZ.rglob("*.html")
                   if not (set(p.relative_to(RAIZ).parts) & EXCLUIR) and "docs/design-system" in p.read_text(encoding="utf-8", errors="ignore")]
        r.ok("guía del sistema visual: ninguna página pública la enlaza", not enlazan, str(enlazan[:3]))
        faltan = [u for u in re.findall(r'(?:src|href)="((?:\.\./)+[^"#?]+)', g) if not (guia.parent / u).resolve().exists()]
        r.ok("guía del sistema visual: todas sus hojas, imágenes y enlaces internos existen", not faltan, str(faltan[:3]))
    vis = instrucciones_visibles()
    r.ok("ninguna instrucción interna (archivos, scripts) visible al público", not vis, str(vis[:3]))
    print(f"  ({out['paginas']} archivos HTML, {out['sitemap_urls']} direcciones en el sitemap, {len(out['externos'])} enlaces externos únicos)")
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
