#!/usr/bin/env python3
"""Genera el portal del universo Xunniverse en /universo/.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_universo.py

Fuentes:
  - xunniverse/data/cards.json     las cartas del juego. SOLO SE LEE: nunca se modifica.
  - datos/universo/*.json          lo que escribís vos: personajes, lugares, historias,
                                   cronología, relaciones, spoilers y novedades.

La primera vez crea datos/universo/ con una ficha vacía por cada carta de Personaje y de
Ubicación (solo con el nombre y la carta). Las cartas nuevas que se agreguen al juego se suman
solas como fichas vacías. Nada canónico se inventa: lo que no completes no aparece.
"""
import json
import math
import random
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import (AUTOR, RAIZ, SITIO, actualizar_versiones_portada, cabecera,  # noqa: E402
                   cabeza_comun, compartir, e, escribir_sitemap, pie, version)

CARPETA = "universo"
NOMBRE = "Xunniverse"
# Avisos para quien edita el sitio: se muestran en la consola al generar, nunca en la página pública.
AVISOS_EDITOR = []
# Fichas sin contenido canónico: se publican con noindex y quedan fuera del sitemap hasta que se completen.
FICHAS_SIN_INDEXAR = []
DATOS = RAIZ / "datos" / "universo"
CARTAS = RAIZ / "xunniverse" / "data" / "cards.json"
TIPO_CARTA = {"P": "Personaje", "U": "Ubicación", "O": "Objeto"}
CATEGORIAS = {"personaje": "Personaje", "entidad-primordial": "Entidad primordial", "grupo": "Grupo o facción"}
GRUPOS = {"Facción", "Clan", "Criaturas", "Villanos"}
CLASES_LUGAR = {"Planeta": "planeta", "Mundo": "mundo", "Dimensión": "dimension", "Plano": "plano",
                "Reino": "reino", "Región": "region", "Ciudad": "ciudad"}
NOMBRES_CLASE = {"planeta": "Planeta", "mundo": "Mundo", "dimension": "Dimensión", "plano": "Plano",
                 "reino": "Reino", "region": "Región", "ciudad": "Ciudad", "lugar": "Lugar"}
ORDEN_CLASES = ["dimension", "plano", "mundo", "planeta", "reino", "region", "ciudad", "lugar"]
TIPOS_RELACION = ["aliado", "enemigo", "familia", "pareja", "mentor", "aprendiz", "creador", "creación",
                  "rival", "versión", "miembro", "líder", "habitante", "otro"]


def slugificar(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def img_carta(cid, base):
    return f"{base}xunniverse/img/ORG-{int(cid):03d}.jpg"


def leer_json(ruta, defecto):
    if ruta.exists():
        return json.loads(ruta.read_text(encoding="utf-8"))
    return defecto


def guardar_json(ruta, datos):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ------------------------------------------------------------ datos editables
INSTRUCCIONES_FICHAS = [
    "Fichas del universo. Se crearon a partir de las cartas del juego: SOLO tienen el nombre y la carta.",
    "Completá lo que quieras; los campos vacíos no se muestran. Después ejecutá: python3 herramientas/generar_sitio.py",
    "Textos con spoiler: en vez de \"texto\", escribí {\"texto\": \"...\", \"spoiler\": true, \"historia\": \"el-portal\"}.",
    "Ficha entera con spoiler: \"spoiler\": true. Ficha que todavía no querés publicar: \"publicado\": false.",
    "relaciones: [{\"con\": \"clave-de-otra-ficha\", \"tipo\": \"aliado\", \"nota\": \"\", \"spoiler\": false}]",
    "  tipos sugeridos: " + ", ".join(TIPOS_RELACION),
    "historias / primera_aparicion: claves de datos/universo/historias.json. cartas: números de carta del juego.",
    "ilustracion: ruta de una imagen propia (img/universo/...). Si queda vacía, se usa la ilustración de su carta.",
]


def sembrar(cartas, proyectos):
    """Crea los archivos que falten y suma fichas vacías para las cartas nuevas. No pisa nada."""
    DATOS.mkdir(parents=True, exist_ok=True)
    cambios = []

    pj = leer_json(DATOS / "personajes.json", {"_instrucciones": INSTRUCCIONES_FICHAS + [
        "categoria: personaje | entidad-primordial | grupo. Se sugirió según el texto de cada carta "
        "(«primordial»; «Facción», «Clan», «Criaturas» o «Villanos»). Cambialo si no corresponde."], "fichas": {}})
    usadas = {c for f in pj["fichas"].values() for c in f.get("cartas", [])}
    for c in cartas:
        if c["t"] != "P" or c["id"] in usadas:
            continue
        clave = slugificar(c["n"])
        while clave in pj["fichas"]:
            clave += "-" + str(c["id"])
        cat = "entidad-primordial" if re.search(r"\bprimordial\b", c["ds"], re.I) else (
            "grupo" if c["ds"].split(",")[0].strip() in GRUPOS else "personaje")
        pj["fichas"][clave] = {"nombre": c["n"], "categoria": cat, "alias": [], "ilustracion": "",
                               "biografia": [], "afiliacion": [], "poderes": [], "origen": "",
                               "primera_aparicion": "", "historias": [], "relaciones": [],
                               "cartas": [c["id"]], "spoiler": False, "publicado": True}
        cambios.append(f"personaje «{c['n']}»")

    lu = leer_json(DATOS / "lugares.json", {"_instrucciones": INSTRUCCIONES_FICHAS + [
        "clase: " + " | ".join(ORDEN_CLASES) + ". Se sugirió según la primera palabra del texto de la carta."],
        "fichas": {}})
    usadas = {c for f in lu["fichas"].values() for c in f.get("cartas", [])}
    for c in cartas:
        if c["t"] != "U" or c["id"] in usadas:
            continue
        clave = slugificar(c["n"])
        while clave in lu["fichas"]:
            clave += "-" + str(c["id"])
        primera = c["ds"].split(",")[0].split(" ")[0]
        lu["fichas"][clave] = {"nombre": c["n"], "clase": CLASES_LUGAR.get(primera, "lugar"), "ilustracion": "",
                               "descripcion": [], "historias": [], "relaciones": [], "cartas": [c["id"]],
                               "spoiler": False, "publicado": True}
        cambios.append(f"lugar «{c['n']}»")

    if not (DATOS / "historias.json").exists():
        hi = {"_instrucciones": [
            "Historias del universo. «proyecto» enlaza con su ficha de datos/proyectos.json (de ahí salen título, formato y logline).",
            "Se sumaron los proyectos publicados en la web, porque la presentación de Xunniverse dice «Todas mis historias, un mismo universo».",
            "Si alguna no corresponde, poné \"publicado\": false. Para una historia sin proyecto, completá titulo, formato y logline.",
            "en_el_universo: textos sobre cómo se conecta con el universo (admite spoilers como en las fichas).",
            "personajes / lugares: claves de las fichas."], "fichas": {}}
        for clave, p in proyectos["proyectos"].items():
            if clave == "xunniverse":
                continue
            hi["fichas"][clave] = {"proyecto": clave, "titulo": "", "formato": "", "logline": "",
                                   "en_el_universo": [], "personajes": [], "lugares": [],
                                   "spoiler": False, "publicado": True}
        guardar_json(DATOS / "historias.json", hi)
        cambios.append("historias.json")
    if not (DATOS / "cronologia.json").exists():
        guardar_json(DATOS / "cronologia.json", {"_instrucciones": [
            "Cronología del universo, en orden. Nada se completó: está todo por escribir.",
            "Cada evento: {\"cuando\": \"Año 520\", \"titulo\": \"...\", \"texto\": \"...\", \"historias\": [], "
            "\"personajes\": [], \"lugares\": [], \"spoiler\": false, \"publicado\": true}",
            "El orden es el de la lista: el primero es el más antiguo."], "eventos": []})
        cambios.append("cronologia.json")
    if not (DATOS / "config.json").exists():
        guardar_json(DATOS / "config.json", {
            "_instrucciones": [
                "spoilers: \"advertir\" (se publican ocultos detrás de un botón «Mostrar spoiler») u "
                "\"omitir\" (no se publican: ni siquiera quedan en el código de la página).",
                "presentacion: párrafos de la portada del universo. destacados: claves de fichas para la portada.",
                "novedades: la más nueva arriba."],
            "spoilers": "advertir",
            "presentacion": [
                "Todas mis historias, un mismo universo. Cada obra se sostiene sola; juntas, esconden algo más grande.",
                "Un juego de cartas para dos jugadores donde se cruzan los personajes y los mundos de todas mis historias."],
            "destacados": [],
            "novedades": [{"fecha": "Noviembre 2026", "titulo": "Xunniverse ya se juega online",
                           "texto": "Creá una sala y jugá con un amigo o contra la IA.", "href": "xunniverse/"}]})
        cambios.append("config.json")
    guardar_json(DATOS / "personajes.json", pj)
    guardar_json(DATOS / "lugares.json", lu)
    if cambios:
        print("  datos/universo: se sumó " + (", ".join(cambios[:6]) + (f" y {len(cambios) - 6} más" if len(cambios) > 6 else "")))


# ------------------------------------------------------------ textos con spoiler
class Spoilers:
    def __init__(self, modo, historias):
        self.modo = modo if modo in ("advertir", "omitir") else "advertir"
        self.historias = historias

    def de(self, v):
        """Normaliza un texto: (contenido, es_spoiler, historia)."""
        if isinstance(v, dict):
            return v.get("texto", ""), bool(v.get("spoiler")), v.get("historia", "")
        return str(v), False, ""

    def publico(self, v):
        """Texto sin spoiler (para buscadores, descripciones y el índice)."""
        t, s, _ = self.de(v)
        return "" if s else t

    def html(self, v, envoltura="p"):
        t, s, h = self.de(v)
        if not t:
            return ""
        if not s:
            return f"<{envoltura}>{e(t)}</{envoltura}>"
        if self.modo == "omitir":
            return ""
        de = f" de {e(self.historias[h]['titulo'])}" if h in self.historias else ""
        return (f'<details class="spoiler"><summary>Spoiler{de}: mostrar</summary>'
                f'<{envoltura}>{e(t)}</{envoltura}></details>')


# ------------------------------------------------------------ armado del modelo
def cargar():
    cartas = json.loads(CARTAS.read_text(encoding="utf-8"))
    proyectos = json.loads((RAIZ / "datos/proyectos.json").read_text(encoding="utf-8"))
    sembrar(cartas, proyectos)
    conf = leer_json(DATOS / "config.json", {})
    pj = leer_json(DATOS / "personajes.json", {})["fichas"]
    lu = leer_json(DATOS / "lugares.json", {})["fichas"]
    hi = leer_json(DATOS / "historias.json", {})["fichas"]
    cr = leer_json(DATOS / "cronologia.json", {}).get("eventos", [])
    por_id = {c["id"]: c for c in cartas}

    modo = conf.get("spoilers", "advertir")
    omitidas = set()  # en modo «omitir», las fichas enteras con spoiler no se publican
    historias = {}
    for k, h in hi.items():
        if h.get("publicado", True) is False:
            continue
        if h.get("spoiler") and modo == "omitir":
            omitidas.add(k)
            continue
        p = proyectos["proyectos"].get(h.get("proyecto", ""), {})
        historias[k] = dict(h, clave=k, tipo="historia",
                            titulo=h.get("titulo") or p.get("titulo") or k,
                            formato=h.get("formato") or p.get("formato_texto", ""),
                            genero=p.get("genero", ""), logline=h.get("logline") or p.get("logline", ""),
                            url_proyecto=f"proyectos/{h['proyecto']}/" if h.get("proyecto") in proyectos["proyectos"] else "")
    sp = Spoilers(conf.get("spoilers", "advertir"), historias)

    fichas = {}
    for tipo, coleccion in (("personaje", pj), ("lugar", lu)):
        for k, f in coleccion.items():
            if f.get("publicado", True) is False:
                continue
            if f.get("spoiler") and sp.modo == "omitir":
                omitidas.add(k)
                continue
            if k in fichas or k in historias:
                raise SystemExit(f"La clave «{k}» está repetida entre personajes, lugares o historias.")
            for cid in f.get("cartas", []):
                if cid not in por_id:
                    raise SystemExit(f"«{k}»: la carta {cid} no existe en xunniverse/data/cards.json")
            fichas[k] = dict(f, clave=k, tipo=tipo)
    todas = {**fichas, **historias}
    no_publicadas = {k for k, f in list(pj.items()) + list(lu.items()) + list(hi.items()) if f.get("publicado", True) is False} | omitidas
    for k, f in todas.items():
        # Las referencias a fichas que no se publican se quitan en silencio (no se nombran).
        f["relaciones"] = [r for r in f.get("relaciones", []) if r.get("con") not in no_publicadas]
        for campo in ("historias", "personajes", "lugares"):
            f[campo] = [x for x in f.get(campo, []) if x not in no_publicadas]
        if f.get("primera_aparicion") in no_publicadas:
            f["primera_aparicion"] = ""
    for k, f in todas.items():
        for r in f.get("relaciones", []):
            if r.get("con") not in todas:
                raise SystemExit(f"«{k}»: la relación apunta a «{r.get('con')}», que no existe.")
        for h in f.get("historias", []) + ([f["primera_aparicion"]] if f.get("primera_aparicion") else []):
            if h not in historias:
                raise SystemExit(f"«{k}»: la historia «{h}» no existe en datos/universo/historias.json.")
        for clave in f.get("personajes", []) + f.get("lugares", []):
            if clave not in fichas:
                raise SystemExit(f"«{k}»: «{clave}» no es una ficha de personaje ni de lugar.")

    # Carta → ficha (la primera que la reclama)
    carta_ficha = {}
    for k, f in fichas.items():
        for cid in f.get("cartas", []):
            carta_ficha.setdefault(cid, k)

    # Menciones en el texto de las cartas (dato del juego, no canon)
    nombres = sorted(((c["n"], c["id"]) for c in cartas if len(c["n"]) > 3), key=lambda x: -len(x[0]))
    menciones = []
    for c in cartas:
        txt = c["fx"] + " " + c["ds"]
        for n, cid in nombres:
            if cid != c["id"] and re.search(r"(?<!\w)" + re.escape(n) + r"(?!\w)", txt):
                menciones.append((c["id"], cid))
    return conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp


def url_de(f, base):
    carpeta = {"personaje": "personajes", "lugar": "mundos", "historia": "historias"}[f["tipo"]]
    return f"{base}{CARPETA}/{carpeta}/{f['clave']}/"


def imagen(f, por_id, base):
    if f.get("ilustracion"):
        return f"{base}{f['ilustracion']}"
    if f.get("cartas"):
        return img_carta(f["cartas"][0], base)
    return ""


def etiqueta(f):
    if f["tipo"] == "personaje":
        return CATEGORIAS.get(f.get("categoria"), "Personaje")
    if f["tipo"] == "lugar":
        return NOMBRES_CLASE.get(f.get("clase"), "Lugar")
    return f.get("formato") or "Historia"


def nodo_id_carta(cid, carta_ficha, por_id):
    k = carta_ficha.get(cid)
    return k if k else f"carta-{cid}"


# ------------------------------------------------------------ mapa de conexiones
def conexiones(fichas, historias, por_id, carta_ficha, menciones, sp):
    """Nodos y aristas del mapa. Tipos: relacion (canon, la escribís vos), historia (aparece en),
    mencion (el texto de una carta nombra a otra carta: dato del juego, no canon)."""
    aristas, vistas = [], set()

    def sumar(a, b, tipo, texto, spoiler=False):
        if a == b:
            return
        clave = (min(a, b), max(a, b), tipo)
        if clave in vistas:
            return
        vistas.add(clave)
        aristas.append({"a": a, "b": b, "tipo": tipo, "texto": texto, "spoiler": spoiler})

    todas = {**fichas, **historias}
    for k, f in todas.items():
        if f.get("spoiler") and sp.modo == "omitir":
            continue
        for r in f.get("relaciones", []):
            if r.get("spoiler") and sp.modo == "omitir":
                continue
            otro = todas[r["con"]]
            texto = f"{f.get('nombre') or f.get('titulo')} → {otro.get('nombre') or otro.get('titulo')}: {r.get('tipo', 'relación')}"
            if r.get("nota") and not r.get("spoiler"):
                texto += f" ({r['nota']})"
            sumar(k, r["con"], "relacion", texto, bool(r.get("spoiler") or f.get("spoiler")))
        for h in set(f.get("historias", []) + ([f["primera_aparicion"]] if f.get("primera_aparicion") else [])):
            sumar(k, h, "historia", f"{f.get('nombre')} aparece en {historias[h]['titulo']}", bool(f.get("spoiler")))
        for clave in f.get("personajes", []) + f.get("lugares", []):
            sumar(k, clave, "historia", f"{fichas[clave]['nombre']} aparece en {f['titulo']}", bool(f.get("spoiler")))
    for a, b in menciones:
        na, nb = nodo_id_carta(a, carta_ficha, por_id), nodo_id_carta(b, carta_ficha, por_id)
        if (na in fichas and fichas[na].get("spoiler")) or (nb in fichas and fichas[nb].get("spoiler")):
            if sp.modo == "omitir":
                continue
        sumar(na, nb, "mencion", f"La carta «{por_id[a]['n']}» nombra a «{por_id[b]['n']}»")

    ids = {x for ar in aristas for x in (ar["a"], ar["b"])}
    nodos = []
    for i in sorted(ids):
        if i in fichas:
            f = fichas[i]
            tipo = "entidad" if f.get("categoria") == "entidad-primordial" else f["tipo"]
            nodos.append({"id": i, "nombre": f["nombre"], "tipo": tipo, "url": url_de(f, "../../")})
        elif i in historias:
            nodos.append({"id": i, "nombre": historias[i]["titulo"], "tipo": "historia", "url": url_de(historias[i], "../../")})
        else:
            cid = int(i.split("-")[1])
            nodos.append({"id": i, "nombre": por_id[cid]["n"], "tipo": "objeto" if por_id[cid]["t"] == "O" else "carta",
                          "url": f"../cartas/?carta={cid}"})
    disponer(nodos, aristas)
    return nodos, aristas


def disponer(nodos, aristas, ancho=1000, alto=760, vueltas=320):
    """Ubicación fija de cada nodo (fuerzas, con semilla: siempre da el mismo dibujo)."""
    rnd = random.Random(20261204)
    pos = {n["id"]: [rnd.uniform(0, ancho), rnd.uniform(0, alto)] for n in nodos}
    vec = {n["id"]: set() for n in nodos}
    for a in aristas:
        vec[a["a"]].add(a["b"])
        vec[a["b"]].add(a["a"])
    k = math.sqrt(ancho * alto / max(1, len(nodos))) * 0.9
    ids = list(pos)
    t = ancho / 8
    for _ in range(vueltas):
        mov = {i: [0.0, 0.0] for i in ids}
        for x in range(len(ids)):
            px = pos[ids[x]]
            for y in range(x + 1, len(ids)):
                py = pos[ids[y]]
                dx, dy = px[0] - py[0], px[1] - py[1]
                d2 = dx * dx + dy * dy + 0.01
                f = k * k / d2
                mov[ids[x]][0] += dx * f; mov[ids[x]][1] += dy * f
                mov[ids[y]][0] -= dx * f; mov[ids[y]][1] -= dy * f
        for a in aristas:
            pa, pb = pos[a["a"]], pos[a["b"]]
            dx, dy = pa[0] - pb[0], pa[1] - pb[1]
            d = math.sqrt(dx * dx + dy * dy) + 0.01
            f = d / k
            mov[a["a"]][0] -= dx * f; mov[a["a"]][1] -= dy * f
            mov[a["b"]][0] += dx * f; mov[a["b"]][1] += dy * f
        for i in ids:
            # gravedad suave hacia el centro: los grupos sueltos no se van lejos
            mov[i][0] += (ancho / 2 - pos[i][0]) * 0.02 * len(vec[i] or [0])
            mov[i][1] += (alto / 2 - pos[i][1]) * 0.02 * len(vec[i] or [0])
            d = math.hypot(*mov[i]) + 0.01
            pos[i][0] = min(ancho - 20, max(20, pos[i][0] + mov[i][0] / d * min(d, t)))
            pos[i][1] = min(alto - 20, max(20, pos[i][1] + mov[i][1] / d * min(d, t)))
        t *= 0.985
    for n in nodos:
        n["x"], n["y"] = round(pos[n["id"]][0], 1), round(pos[n["id"]][1], 1)
        n["grado"] = len(vec[n["id"]])


# ------------------------------------------------------------ piezas de página
def submenu(base, activo):
    items = [("", "Inicio"), ("personajes/", "Personajes"), ("entidades/", "Entidades"), ("mundos/", "Mundos"),
             ("historias/", "Historias"), ("cronologia/", "Cronología"), ("cartas/", "Cartas"), ("mapa/", "Mapa")]
    lis = "".join(f'<li><a href="{base}{CARPETA}/{r}"{" aria-current=\"page\"" if r == activo else ""}>{t}</a></li>'
                  for r, t in items)
    return (f'<nav class="uni-sub" aria-label="{NOMBRE}"><div class="envoltura">'
            f'<a class="uni-marca" href="{base}{CARPETA}/"><img src="{base}xunniverse/img/logo.png" alt="" width="28" height="28">{NOMBRE}</a>'
            f'<ul>{lis}<li><a class="uni-jugar" href="{base}xunniverse/">Jugar</a></li></ul></div></nav>')


_OG = None


def imagen_og():
    """Imagen para compartir del universo (se crea una vez con Pillow, como las de las otras secciones)."""
    global _OG
    if _OG:
        return _OG
    ruta = "img/universo/og.jpg"
    if not (RAIZ / ruta).exists():
        try:
            from PIL import Image, ImageDraw, ImageFont
            fu = RAIZ / "herramientas/fuentes"
            negra = ImageFont.truetype(str(fu / "Montserrat-Variable.ttf"), 150)
            negra.set_variation_by_name("Black")
            guion = ImageFont.truetype(str(fu / "CourierPrime-Bold.ttf"), 28)
        except (ImportError, OSError):
            _OG = "img/portada/hojeos-3-1280.jpg"
            return _OG
        img = Image.new("RGB", (1200, 630), (0, 0, 0))
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, 1200, 14), fill=(215, 40, 31))
        d.text((72, 92), "INT. MESA DE JUEGO – NOCHE", font=guion, fill=(239, 91, 79))
        d.text((64, 170), "XUNNIVERSE", font=negra, fill=(241, 238, 232))
        d.line((72, 400, 560, 400), fill=(215, 40, 31), width=3)
        d.text((72, 430), "Personajes · Mundos · Historias · Cartas", font=guion, fill=(241, 238, 232))
        d.text((72, 480), "EL UNIVERSO DE GONZALO PALOMEQUE", font=guion, fill=(162, 157, 150))
        (RAIZ / ruta).parent.mkdir(parents=True, exist_ok=True)
        img.save(RAIZ / ruta, "JPEG", quality=86, optimize=True, progressive=True)
        print("  creada", ruta)
    _OG = ruta
    return _OG


def cabeza(titulo, desc, url, base, ver, og_img="", tipo="website", extra="", og_alt=""):
    if not og_img:
        og_img, og_alt = f"{base}{imagen_og()}", "Universo Xunniverse, de Gonzalo Palomeque"
    og_abs = SITIO + "/" + og_img.replace(base, "", 1) if og_img.startswith(base) else og_img
    og_alt = og_alt or titulo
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
<meta property="og:type" content="{tipo}">
<meta property="og:locale" content="es_UY">
<meta property="og:site_name" content="{NOMBRE} · {AUTOR}">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{e(og_abs)}">
<meta property="og:image:alt" content="{e(og_alt)}">
<meta name="twitter:card" content="summary_large_image">
{cabeza_comun(base, ["universo.css"], ver)}
{extra}</head>
<body class="universo">
{cabecera(base, "juegos")}"""


def cierre(base, ver, scripts=""):
    return f"""{scripts}
{pie(base, ver)}
</body>
</html>
"""


def ficha_carta(c, base, enlace_ficha="", con_imagen=True):
    """Bloque con los datos de una carta (tal como están en el juego)."""
    filas = [("Tipo", TIPO_CARTA.get(c["t"], c["t"])), ("Clase", c.get("cl")),
             ("Afinidad", ", ".join(c["af"])), ("Minerales", ", ".join(c["mt"])),
             ("Coste", c.get("c")), ("Al bajarla a Minerales", f"+{c['m']}" if c.get("m") else ""),
             ("Ataque", c.get("a")), ("Defensa", c.get("d")), ("Rareza", c.get("r"))]
    dl = "".join(f"<dt>{k}</dt><dd>{e(v)}</dd>" for k, v in filas if v not in (None, "", []))
    efecto = "".join(f"<li>{e(x.lstrip('• ').strip())}</li>" for x in c["fx"].split("\n") if x.strip())
    imagen_carta = (f'<a class="carta-img" href="{base}{CARPETA}/cartas/?carta={c["id"]}"><img src="{img_carta(c["id"], base)}" '
                    f'alt="Carta «{e(c["n"])}» del juego Xunniverse" width="478" height="668" loading="lazy"></a>') if con_imagen else ""
    return f"""<article class="carta-ficha{"" if con_imagen else " sin-imagen"}">
  {imagen_carta}
  <div>
    <p class="uni-rot">Carta N.º {c['id']:03d}</p>
    <h3 class="carta-nombre">{e(c['n'])}</h3>
    <dl class="carta-datos">{dl}</dl>
    {f'<h4 class="carta-sub">Efecto</h4><ul class="carta-efecto">{efecto}</ul>' if efecto else ''}
    {f'<p class="carta-ds">{e(c["ds"])}</p>' if c.get("ds") else ''}
    <p class="carta-links"><a href="{base}{CARPETA}/cartas/?carta={c['id']}">Ver en el catálogo</a>{f' · <a href="{enlace_ficha}">Ficha</a>' if enlace_ficha else ''}</p>
  </div>
</article>"""


def lista_textos(titulo, valores, sp, ide):
    items = "".join(sp.html(v, "li") for v in valores)
    if not items:
        return ""
    return f'<section class="uni-bloque" aria-labelledby="t-{ide}"><h2 class="uni-h" id="t-{ide}">{titulo}</h2><ul class="uni-lista">{items}</ul></section>'


def parrafos(titulo, valores, sp, ide):
    items = "".join(sp.html(v) for v in valores)
    if not items:
        return ""
    return f'<section class="uni-bloque" aria-labelledby="t-{ide}"><h2 class="uni-h" id="t-{ide}">{titulo}</h2><div class="uni-texto">{items}</div></section>'


def miniatura(f, base, por_id, sp, extra=""):
    """Tarjeta tipo cromo para los índices."""
    img = imagen(f, por_id, base)
    resumen = ""
    if not f.get("spoiler") and f.get("cartas"):
        resumen = por_id[f["cartas"][0]]["ds"]
    if f["tipo"] == "historia":
        resumen = f.get("logline", "")
    nombre = f.get("nombre") or f.get("titulo")
    afin = ", ".join(por_id[f["cartas"][0]]["af"]) if f.get("cartas") else ""
    buscar = nombre if f.get("spoiler") else " ".join(
        [nombre] + [sp.publico(a) for a in f.get("alias", [])] + [resumen] + [sp.publico(x) for x in f.get("biografia", []) + f.get("descripcion", [])])
    datos = (f' data-buscar="{e(buscar)}" data-categoria="{e(f.get("categoria") or f.get("clase") or "")}"'
             f' data-afinidad="{e(afin or "Sin afinidad")}" data-historias="{e(" ".join(f.get("historias", [])))}"'
             f' data-afiliacion="{"" if f.get("spoiler") else e("|".join(sp.publico(a) for a in f.get("afiliacion", [])))}"')
    aviso = '<span class="aviso-spoiler">Contiene spoilers</span>' if f.get("spoiler") else ""
    return f"""<li class="cromo"{datos}>
  <a href="{url_de(f, base)}">
    <span class="cromo-img">{f'<img src="{img}" alt="" width="478" height="668" loading="lazy" decoding="async">' if img else f'<span class="cromo-vacio">{e(nombre[:1])}</span>'}</span>
    <span class="cromo-et">{e(etiqueta(f))}</span>
    <b class="cromo-nombre">{e(nombre)}</b>
    {aviso}{extra}
  </a>
</li>"""


# ------------------------------------------------------------ páginas
def pagina_ficha(f, anterior, siguiente, ctx, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../../../"
    url = SITIO + "/" + url_de(f, "")
    nombre = f.get("nombre") or f.get("titulo")
    es_hist = f["tipo"] == "historia"
    carpeta = {"personaje": "personajes", "lugar": "mundos", "historia": "historias"}[f["tipo"]]
    seccion = {"personaje": "Personajes", "lugar": "Mundos, planetas y dimensiones", "historia": "Historias"}[f["tipo"]]

    desc = ""
    if not f.get("spoiler"):
        desc = (f.get("logline") if es_hist else "") or next((sp.publico(x) for x in f.get("biografia", []) + f.get("descripcion", []) if sp.publico(x)), "") \
            or (por_id[f["cartas"][0]]["ds"] if f.get("cartas") else "")
    desc = desc or f"{etiqueta(f)} del universo {NOMBRE}, de {AUTOR}."
    # la sinopsis de una historia es la misma que la de su página de proyecto: se aclara el contexto
    if es_hist and NOMBRE not in desc:
        desc = f"{NOMBRE}: {desc}"
    if len(desc) < 70 and NOMBRE not in desc:
        desc = f"{desc.rstrip('.')}. Ficha del universo {NOMBRE}, de {AUTOR}."
    if len(desc) > 160:
        desc = desc[:157].rsplit(" ", 1)[0] + "…"

    img = imagen(f, por_id, base)
    cuerpo = []
    if es_hist:
        if f.get("logline"):
            cuerpo.append(f'<p class="uni-logline">{e(f["logline"])}</p>')
        cuerpo.append(parrafos("En el universo", f.get("en_el_universo", []), sp, "universo"))
        for clave_lista, titulo in (("personajes", "Personajes"), ("lugares", "Lugares")):
            elegidos = [fichas[k] for k in f.get(clave_lista, [])]
            elegidos += [x for x in fichas.values() if f["clave"] in x.get("historias", []) + [x.get("primera_aparicion")] and x not in elegidos and x["tipo"] == clave_lista[:-1].replace("lugare", "lugar")]
            if elegidos:
                cuerpo.append(f'<section class="uni-bloque"><h2 class="uni-h">{titulo}</h2><ul class="cromos chicos">{"".join(miniatura(x, base, por_id, sp) for x in elegidos)}</ul></section>')
        if f.get("url_proyecto"):
            cuerpo.append(f'<p class="uni-ver-proyecto"><a class="boton linea" href="{base}{f["url_proyecto"]}">Ver el proyecto: {e(f["titulo"])}</a></p>')
    else:
        alias = [sp.publico(a) for a in f.get("alias", []) if sp.publico(a)]
        if alias:
            cuerpo.append(f'<p class="uni-alias">También conocido como: {e(", ".join(alias))}</p>')
        cuerpo.append(parrafos("Biografía" if f["tipo"] == "personaje" else "Descripción",
                               f.get("biografia", []) + f.get("descripcion", []), sp, "bio"))
        datos = []
        if f.get("origen"):
            t = sp.html(f["origen"], "dd")
            if t:
                datos.append(f"<dt>Origen</dt>{t}")
        if f.get("primera_aparicion"):
            h = historias[f["primera_aparicion"]]
            datos.append(f'<dt>Primera aparición</dt><dd><a href="{url_de(h, base)}">{e(h["titulo"])}</a></dd>')
        if f.get("historias"):
            datos.append("<dt>Historias</dt><dd>" + ", ".join(f'<a href="{url_de(historias[h], base)}">{e(historias[h]["titulo"])}</a>' for h in f["historias"]) + "</dd>")
        afil = [sp.html(a, "span") for a in f.get("afiliacion", [])]
        if any(afil):
            datos.append("<dt>Afiliación</dt><dd>" + " ".join(x for x in afil if x) + "</dd>")
        if datos:
            cuerpo.append(f'<section class="uni-bloque"><h2 class="uni-h">Datos</h2><dl class="uni-datos">{"".join(datos)}</dl></section>')
        cuerpo.append(lista_textos("Poderes y habilidades", f.get("poderes", []), sp, "poderes"))

    # Relaciones canónicas (las de esta ficha y las que otras fichas declaran hacia esta)
    todas = {**fichas, **historias}
    rels = [(r, todas[r["con"]]) for r in f.get("relaciones", [])]
    rels += [(dict(r, inversa=True), x) for x in todas.values() for r in x.get("relaciones", []) if r.get("con") == f["clave"]]
    items = []
    for r, otro in rels:
        if r.get("spoiler") and sp.modo == "omitir":
            continue
        tipo = r.get("tipo", "relación") + (" (según su ficha)" if r.get("inversa") else "")
        linea = f'<a href="{url_de(otro, base)}">{e(otro.get("nombre") or otro.get("titulo"))}</a> <span class="rel-tipo">{e(tipo)}</span>' + (f' — {e(r["nota"])}' if r.get("nota") else "")
        items.append(f'<li><details class="spoiler"><summary>Spoiler: mostrar</summary>{linea}</details></li>' if r.get("spoiler") else f"<li>{linea}</li>")
    if items:
        cuerpo.append(f'<section class="uni-bloque"><h2 class="uni-h">Relaciones</h2><ul class="uni-rel">{"".join(items)}</ul></section>')

    # Cartas asociadas y menciones en el juego
    if f.get("cartas"):
        cuerpo.append('<section class="uni-bloque" aria-labelledby="t-cartas"><h2 class="uni-h" id="t-cartas">'
                      + ("Carta asociada" if len(f["cartas"]) == 1 else "Cartas asociadas") + "</h2>"
                      + "".join(ficha_carta(por_id[c], base, con_imagen=bool(f.get("ilustracion")) or k > 0) for k, c in enumerate(f["cartas"])) + "</section>")
        mias = set(f["cartas"])
        salen = sorted({b for a, b in menciones if a in mias and b not in mias})
        entran = sorted({a for a, b in menciones if b in mias and a not in mias})

        def enlace(cid):
            k = carta_ficha.get(cid)
            destino = url_de(fichas[k], base) if k else f"{base}{CARPETA}/cartas/?carta={cid}"
            return f'<li><a href="{destino}">{e(por_id[cid]["n"])}</a> <small>{TIPO_CARTA[por_id[cid]["t"]]}</small></li>'
        if salen or entran:
            cuerpo.append('<section class="uni-bloque"><h2 class="uni-h">En el texto de las cartas</h2>'
                          '<p class="uni-nota">Menciones dentro del juego: muestran qué cartas se nombran entre sí. El juego no es canon.</p>'
                          '<div class="menciones">'
                          + (f'<div><h3>Su carta nombra a</h3><ul>{"".join(enlace(c) for c in salen)}</ul></div>' if salen else "")
                          + (f'<div><h3>Lo nombran las cartas</h3><ul>{"".join(enlace(c) for c in entran)}</ul></div>' if entran else "")
                          + "</div></section>")

    contenido = "\n".join(x for x in cuerpo if x)
    vacia = not any([f.get("biografia"), f.get("descripcion"), f.get("poderes"), f.get("origen"), f.get("en_el_universo"), f.get("relaciones")])
    # Sin contenido canónico propio, la ficha no se indexa ni entra en el sitemap (se publica igual, con sus datos del juego).
    # Para las historias cuentan su lugar en el universo y sus personajes o lugares; el logline solo repite el de su proyecto.
    sustancial = (any([f.get("en_el_universo"), f.get("personajes"), f.get("lugares"), f.get("relaciones")]) if es_hist else not vacia)
    if not sustancial:
        FICHAS_SIN_INDEXAR.append(url_de(f, ""))
    pendiente = ('<p class="uni-pendiente">Esta ficha todavía no tiene contenido canónico: por ahora muestra solo los datos del juego.</p>'
                 if vacia and not es_hist else "")
    if f.get("spoiler") and sp.modo == "advertir":
        contenido = (f'<details class="spoiler ficha-spoiler"><summary>Esta ficha contiene spoilers: mostrar</summary>{contenido}</details>')

    def vecino(o, rot):
        if not o:
            return "<span></span>"
        return f'<a href="../{o["clave"]}/"><small>{rot}</small><b>{e(o.get("nombre") or o.get("titulo"))}</b></a>'

    ld = {"@context": "https://schema.org", "@type": "CreativeWork" if es_hist else "Thing", "name": nombre, "url": url,
          "description": desc, "isPartOf": {"@type": "CreativeWork", "name": NOMBRE, "url": f"{SITIO}/{CARPETA}/"},
          "author": {"@type": "Person", "name": AUTOR}}
    ld_json = json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")
    return f"""{cabeza(f"{nombre} · {seccion} · {NOMBRE}", desc, url, base, ver, img if img and not f.get("spoiler") else "", "article",
                 ('' if sustancial else '<meta name="robots" content="noindex, follow">\n') + f'<script type="application/ld+json">{ld_json}</script>', og_alt=f"{nombre}, en el universo {NOMBRE}")}
{submenu(base, carpeta + "/")}
<main id="contenido" tabindex="-1">
<article class="ficha-uni">
  <header class="ficha-cab">
    <div class="envoltura ficha-cab-in">
      {f'<figure class="ficha-ilus"><img src="{img}" alt="{"" if f.get("spoiler") else "Ilustración de " + e(nombre)}" width="478" height="668" fetchpriority="high"></figure>' if img else ''}
      <div>
        <p class="uni-rot"><a href="../">{seccion}</a> · {e(etiqueta(f))}</p>
        <h1 class="ficha-nombre">{e(nombre)}</h1>
        {f'<p class="ficha-genero">{e(f.get("genero"))}</p>' if es_hist and f.get("genero") else ''}
        {pendiente}
        <div class="acciones">{compartir(url, nombre + " · " + NOMBRE)}</div>
      </div>
    </div>
  </header>
  <div class="envoltura ficha-cuerpo">{contenido}</div>
</article>
<nav class="envoltura" aria-label="Otras fichas">
  <div class="entre">{vecino(anterior, "Anterior")}{vecino(siguiente, "Siguiente")}</div>
  <p class="al-catalogo"><a class="boton" href="../">Volver a {seccion.lower()}</a></p>
</nav>
</main>
{cierre(base, ver)}"""


def pagina_indice(tipo, ctx, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../../"
    if tipo == "personajes":
        lista = [f for f in fichas.values() if f["tipo"] == "personaje"]
        titulo, bajada = "Personajes", "Héroes, villanos, aliados, facciones y entidades del universo."
        opciones = [("categoria", "Tipo", sorted({(f.get("categoria"), CATEGORIAS.get(f.get("categoria"), "")) for f in lista}, key=lambda x: x[1]))]
    else:
        lista = [f for f in fichas.values() if f["tipo"] == "lugar"]
        lista.sort(key=lambda f: (ORDEN_CLASES.index(f.get("clase", "lugar")) if f.get("clase", "lugar") in ORDEN_CLASES else 99, f["nombre"]))
        titulo, bajada = "Mundos, planetas y dimensiones", "Los lugares del universo: dimensiones, planos, mundos, planetas, reinos, regiones y ciudades."
        opciones = [("categoria", "Clase", [(c, NOMBRES_CLASE[c]) for c in ORDEN_CLASES if any(f.get("clase") == c for f in lista)])]
    afinidades = sorted({a for f in lista for c in f.get("cartas", [])[:1] for a in por_id[c]["af"]})
    opciones.append(("afinidad", "Afinidad de su carta", [(a, a) for a in afinidades] + [("Sin afinidad", "Sin afinidad")]))
    hist_usadas = sorted({h for f in lista for h in f.get("historias", [])})
    if hist_usadas:
        opciones.append(("historias", "Historia", [(h, historias[h]["titulo"]) for h in hist_usadas]))
    selects = "".join(
        f'<div class="campo"><label for="f-{k}">{et}</label><select id="f-{k}" name="{k}"><option value="">Todos</option>'
        + "".join(f'<option value="{e(v)}">{e(t)}</option>' for v, t in ops) + "</select></div>"
        for k, et, ops in opciones)
    url = f"{SITIO}/{CARPETA}/{tipo}/"
    return f"""{cabeza(f"{titulo} · {NOMBRE} · {AUTOR}", bajada, url, base, ver)}
{submenu(base, tipo + "/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica"><div class="envoltura">
  <p class="uni-rot">Enciclopedia {NOMBRE}</p>
  <h1 class="uni-titulo">{titulo}</h1>
  <p class="uni-bajada">{bajada} {len(lista)} fichas.</p>
</div></header>
<section class="envoltura uni-indice" aria-label="{titulo}">
  <form class="solo-js controles-uni" data-filtro-de="indice" role="search">
    <div class="campo buscar"><label for="f-q">Buscar</label><input id="f-q" name="q" type="search" autocomplete="off" placeholder="Nombre, alias, texto…"></div>
    {selects}
  </form>
  <p class="uni-cuenta" id="cuenta-indice" role="status" aria-live="polite"></p>
  <ul class="cromos" id="indice">{"".join(miniatura(f, base, por_id, sp) for f in lista)}</ul>
  <p class="uni-vacio" id="indice-vacio" hidden>No hay fichas con esos filtros.</p>
</section>
</main>
{cierre(base, ver, f'<script src="{base}js/universo.js?v={ver}" defer></script>')}"""


def pagina_entidades(ctx, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../../"
    prim = [f for f in fichas.values() if f.get("categoria") == "entidad-primordial"]
    otras = [f for f in fichas.values() if f.get("categoria") != "entidad-primordial" and f.get("cartas")
             and re.search(r"\bentidad\b", por_id[f["cartas"][0]]["ds"], re.I) and not f.get("spoiler")]
    url = f"{SITIO}/{CARPETA}/entidades/"
    return f"""{cabeza(f"Entidades primordiales · {NOMBRE} · {AUTOR}", "Las entidades primordiales del universo Xunniverse, el mundo compartido por las historias y el juego de cartas de Gonzalo Palomeque.", url, base, ver)}
{submenu(base, "entidades/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica cosmica"><div class="envoltura">
  <p class="uni-rot">Enciclopedia {NOMBRE}</p>
  <h1 class="uni-titulo">Entidades primordiales</h1>
  <p class="uni-bajada">Las que las cartas del juego llaman «primordiales». Su lugar en el canon se completa en cada ficha.</p>
</div></header>
<section class="envoltura uni-indice"><ul class="cromos grandes">{"".join(miniatura(f, base, por_id, sp) for f in prim)}</ul></section>
{f'<section class="envoltura uni-indice"><h2 class="uni-h">Otras entidades</h2><p class="uni-nota">Fichas cuya carta las describe como «entidad», sin llamarlas primordiales.</p><ul class="cromos chicos">{"".join(miniatura(f, base, por_id, sp) for f in otras)}</ul></section>' if otras else ''}
</main>
{cierre(base, ver)}"""


def pagina_historias(ctx, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../../"
    url = f"{SITIO}/{CARPETA}/historias/"
    items = "".join(
        f'<li class="historia-uni"><a href="{h["clave"]}/"><span class="uni-rot">{e(h["formato"])}{" · " + e(h["genero"]) if h.get("genero") else ""}</span>'
        f'<b>{e(h["titulo"])}</b><span class="hist-log">{e(h.get("logline", ""))}</span></a></li>' for h in historias.values())
    return f"""{cabeza(f"Historias · {NOMBRE} · {AUTOR}", "Las historias que forman parte del universo Xunniverse: novelas, películas, cómics y series de Gonzalo Palomeque que comparten personajes y mundos.", url, base, ver)}
{submenu(base, "historias/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica"><div class="envoltura">
  <p class="uni-rot">{NOMBRE}</p><h1 class="uni-titulo">Historias</h1>
  <p class="uni-bajada">Cada obra se sostiene sola; juntas, esconden algo más grande.</p>
</div></header>
<section class="envoltura uni-indice"><ul class="historias-uni">{items}</ul></section>
</main>
{cierre(base, ver)}"""


def pagina_cronologia(ctx, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../../"
    url = f"{SITIO}/{CARPETA}/cronologia/"
    todas = {**fichas, **historias}
    items = []
    for ev in cr:
        if ev.get("publicado", True) is False or (ev.get("spoiler") and sp.modo == "omitir"):
            continue
        refs = [todas[k] for k in ev.get("historias", []) + ev.get("personajes", []) + ev.get("lugares", []) if k in todas]
        cuerpo = (f'<h2 class="cr-titulo">{e(ev.get("titulo", ""))}</h2>' + (f'<p>{e(ev["texto"])}</p>' if ev.get("texto") else "")
                  + (f'<p class="cr-refs">{" · ".join(f"<a href=\"{url_de(r, base)}\">{e(r.get("nombre") or r.get("titulo"))}</a>" for r in refs)}</p>' if refs else ""))
        if ev.get("spoiler"):
            cuerpo = f'<details class="spoiler"><summary>Spoiler: mostrar</summary>{cuerpo}</details>'
        items.append(f'<li class="cr-evento"><p class="cr-cuando">{e(ev.get("cuando", ""))}</p><div>{cuerpo}</div></li>')
    lista = (f'<ol class="cronologia">{"".join(items)}</ol>' if items else
             '<div class="uni-pendiente grande"><p><b>La cronología todavía no está escrita.</b></p>'
             '<p>Los acontecimientos van a aparecer acá en orden, con sus personajes, lugares e historias.</p></div>')
    if not items:
        AVISOS_EDITOR.append("Cronología vacía: cargá los acontecimientos en datos/universo/cronologia.json.")
    # Vacía: se publica igual, pero sin indexar y fuera del sitemap hasta que tenga acontecimientos.
    robots = "" if items else '<meta name="robots" content="noindex, follow">'
    return f"""{cabeza(f"Cronología · {NOMBRE} · {AUTOR}", "La cronología del universo Xunniverse: los acontecimientos de las historias de Gonzalo Palomeque, en orden.", url, base, ver, extra=robots)}
{submenu(base, "cronologia/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica"><div class="envoltura"><p class="uni-rot">{NOMBRE}</p><h1 class="uni-titulo">Cronología</h1></div></header>
<section class="envoltura uni-indice">{lista}</section>
</main>
{cierre(base, ver)}"""


def pagina_cartas(ver):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/cartas/"
    return f"""{cabeza(f"Catálogo de cartas · {NOMBRE} · {AUTOR}", "Todas las cartas del juego Xunniverse: personajes, ubicaciones y objetos.", url, base, ver)}
{submenu(base, "cartas/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica"><div class="envoltura">
  <p class="uni-rot">{NOMBRE} · Juego de cartas</p><h1 class="uni-titulo">Catálogo de cartas</h1>
  <p class="uni-bajada">Las cartas se leen directamente del juego: siempre están al día con lo que se juega en <a href="{base}xunniverse/">la mesa online</a>.</p>
</div></header>
<section class="envoltura uni-indice" aria-label="Catálogo de cartas">
  <form class="solo-js controles-uni" id="filtros-cartas" role="search">
    <div class="campo buscar"><label for="c-q">Buscar</label><input id="c-q" name="q" type="search" autocomplete="off" placeholder="Nombre, efecto, descripción…"></div>
    <div class="campo"><label for="c-tipo">Tipo</label><select id="c-tipo" name="tipo"><option value="">Todos</option><option value="P">Personajes</option><option value="U">Ubicaciones</option><option value="O">Objetos</option></select></div>
    <div class="campo"><label for="c-afinidad">Afinidad</label><select id="c-afinidad" name="afinidad"><option value="">Todas</option></select></div>
    <div class="campo"><label for="c-rareza">Rareza</label><select id="c-rareza" name="rareza"><option value="">Todas</option></select></div>
    <div class="campo"><label for="c-clase">Clase</label><select id="c-clase" name="clase"><option value="">Todas</option><option value="Con efecto">Con efecto</option><option value="Sin efecto">Sin efecto</option></select></div>
  </form>
  <p class="uni-cuenta" id="cuenta-cartas" role="status" aria-live="polite">Cargando las cartas del juego…</p>
  <ul class="naipes" id="cartas"></ul>
  <p class="mas"><button class="boton" type="button" id="mas-cartas" hidden>Mostrar más</button></p>
  <noscript><p class="uni-nota">El catálogo lee las cartas del juego y necesita JavaScript. Podés verlas en <a href="{base}xunniverse/">el juego</a>.</p></noscript>
</section>
<dialog class="visor-carta" id="visor-carta" aria-labelledby="vc-nombre">
  <div class="vc-cab"><span class="uni-rot" id="vc-num"></span><button class="visor-btn" type="button" id="vc-cerrar">Cerrar <span aria-hidden="true">✕</span></button></div>
  <div class="vc-cuerpo" id="vc-cuerpo"></div>
  <div class="vc-pie"><button class="visor-btn" type="button" id="vc-ant">← Anterior</button><button class="visor-btn" type="button" id="vc-sig">Siguiente →</button></div>
</dialog>
</main>
{cierre(base, ver, f'<script src="../datos.js?v={ver}" defer></script>{chr(10)}<script src="{base}js/universo.js?v={ver}" defer></script>')}"""


def pagina_mapa(nodos, aristas, ver):
    base = "../../"
    url = f"{SITIO}/{CARPETA}/mapa/"
    return f"""{cabeza(f"Mapa de conexiones · {NOMBRE} · {AUTOR}", "Cómo se conectan los personajes, lugares, objetos e historias del universo Xunniverse.", url, base, ver)}
{submenu(base, "mapa/")}
<main id="contenido" tabindex="-1">
<header class="uni-cabecera chica"><div class="envoltura">
  <p class="uni-rot">{NOMBRE}</p><h1 class="uni-titulo">Mapa de conexiones</h1>
  <p class="uni-bajada">Elegí una ficha para ver con qué se conecta. Las líneas llenas son relaciones del canon; las punteadas, cartas del juego que se nombran entre sí (el juego no es canon).</p>
</div></header>
<section class="envoltura mapa-uni" aria-label="Mapa">
  <form class="solo-js controles-uni" id="mapa-controles">
    <div class="campo buscar"><label for="m-foco">Ver las conexiones de</label><select id="m-foco"><option value="">Todo el mapa</option></select></div>
    <div class="campo"><label for="m-tipo">Conexiones</label><select id="m-tipo"><option value="">Todas</option><option value="relacion">Relaciones del canon</option><option value="historia">Apariciones en historias</option><option value="mencion">Menciones en cartas</option></select></div>
  </form>
  <ul class="leyenda" aria-label="Referencias">
    <li><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5.5" class="n-personaje"/></svg>Personaje</li>
    <li><svg width="14" height="14" aria-hidden="true"><path d="M7 1 13 7 7 13 1 7Z" class="n-entidad"/></svg>Entidad primordial</li>
    <li><svg width="14" height="14" aria-hidden="true"><rect x="2" y="2" width="10" height="10" class="n-lugar"/></svg>Lugar</li>
    <li><svg width="14" height="14" aria-hidden="true"><path d="M7 1.5 13 12.5H1Z" class="n-objeto"/></svg>Objeto</li>
    <li><svg width="14" height="14" aria-hidden="true"><path d="M3 1.5h8l2.5 5.5-2.5 5.5H3L.5 7Z" class="n-historia"/></svg>Historia</li>
    <li><svg width="26" height="14" aria-hidden="true"><line x1="1" y1="7" x2="25" y2="7" class="a-relacion"/></svg>Relación del canon</li>
    <li><svg width="26" height="14" aria-hidden="true"><line x1="1" y1="7" x2="25" y2="7" class="a-mencion"/></svg>Mención en carta</li>
  </ul>
  <p class="uni-cuenta" id="mapa-estado" role="status" aria-live="polite">{len(nodos)} fichas y {len(aristas)} conexiones.</p>
  <div class="mapa-lienzo" id="mapa"><noscript><p class="uni-nota">El mapa interactivo necesita JavaScript. Abajo está la lista completa de conexiones.</p></noscript></div>
  <details class="mapa-lista" id="mapa-lista"><summary>Ver las conexiones como lista</summary><div id="lista-conexiones"></div></details>
</section>
</main>
{cierre(base, ver, f'<script src="../datos.js?v={ver}" defer></script>{chr(10)}<script src="{base}js/universo.js?v={ver}" defer></script>')}"""


def lista_conexiones_html(nodos, aristas):
    """Alternativa accesible del mapa, estática (también sirve sin JavaScript)."""
    por = {n["id"]: n for n in nodos}
    vec = {n["id"]: [] for n in nodos}
    for a in aristas:
        vec[a["a"]].append(a)
        vec[a["b"]].append(a)
    tipo_txt = {"relacion": "Relación del canon", "historia": "Aparece en", "mencion": "Mención en carta"}
    filas = []
    for n in sorted(nodos, key=lambda n: n["nombre"].lower()):
        items = "".join(
            f'<li data-tipo="{a["tipo"]}"><span class="lc-tipo">{tipo_txt[a["tipo"]]}</span> '
            f'<a href="{por[a["b"] if a["a"] == n["id"] else a["a"]]["url"]}">{e(por[a["b"] if a["a"] == n["id"] else a["a"]]["nombre"])}</a>'
            f'{" <span class=lc-sp>(spoiler)</span>" if a.get("spoiler") else ""}<span class="sr">: {e(a["texto"]) if not a.get("spoiler") else ""}</span></li>'
            for a in vec[n["id"]])
        filas.append(f'<li id="lc-{e(n["id"])}" data-nodo="{e(n["id"])}"><a class="lc-nombre" href="{n["url"]}">{e(n["nombre"])}</a> '
                     f'<span class="lc-et">{n["tipo"]}</span><ul>{items}</ul></li>')
    return f'<ul class="lista-conexiones">{"".join(filas)}</ul>'


def pagina_portada(ctx, nodos, ver):
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    base = "../"
    url = f"{SITIO}/{CARPETA}/"
    pers = [f for f in fichas.values() if f["tipo"] == "personaje"]
    prim = [f for f in pers if f.get("categoria") == "entidad-primordial"]
    lug = [f for f in fichas.values() if f["tipo"] == "lugar"]
    dest = [fichas[k] for k in conf.get("destacados", []) if k in fichas]
    if not dest:
        # Sin destacados elegidos: las cartas de Personaje UltraRara (dato del juego, no un ranking propio).
        dest = [f for f in pers if f.get("cartas") and por_id[f["cartas"][0]]["r"] == "UltraRara"][:8]
        titulo_dest = "Las cartas más raras del juego"
        nota_dest = "Personajes con carta UltraRara."
        AVISOS_EDITOR.append("Portada del universo: se muestran las cartas UltraRara. Para elegir otros personajes, completá «destacados» en datos/universo/config.json.")
    else:
        titulo_dest, nota_dest = "Destacados", ""
    present = "".join(sp.html(p) for p in conf.get("presentacion", []))
    def novedad(n):
        texto = f"<span>{e(n['texto'])}</span>" if n.get("texto") else ""
        enlace = f'<a href="{base}{e(n["href"])}">Ver</a>' if n.get("href") else ""
        return f'<li><span class="uni-rot">{e(n.get("fecha", ""))}</span><b>{e(n["titulo"])}</b>{texto}{enlace}</li>'
    nov = "".join(novedad(n) for n in conf.get("novedades", []))
    secciones = [("personajes/", "Personajes", f"{len(pers)} fichas", "Héroes, villanos, aliados y facciones."),
                 ("entidades/", "Entidades primordiales", f"{len(prim)} entidades", "Las fuerzas que dieron origen a todo."),
                 ("mundos/", "Mundos", f"{len(lug)} lugares", "Dimensiones, planetas, reinos y ciudades."),
                 ("historias/", "Historias", f"{len(historias)} historias", "Las obras que forman el universo."),
                 ("cronologia/", "Cronología", f"{len(cr)} acontecimientos" if cr else "por escribir", "El orden de los hechos."),
                 ("cartas/", "Cartas", f"{len(cartas)} cartas", "El catálogo completo del juego."),
                 ("mapa/", "Mapa", f"{len(nodos)} fichas conectadas", "Cómo se cruza todo.")]
    paneles = "".join(f'<li><a href="{r}"><span class="uni-rot">{c}</span><b>{t}</b><span>{d}</span></a></li>' for r, t, c, d in secciones)
    return f"""{cabeza(f"{NOMBRE} · El universo de {AUTOR}", "Xunniverse: el universo compartido de las historias de Gonzalo Palomeque y su juego de cartas. Personajes, entidades, mundos, historias y cartas.", url, base, ver,
                 extra=f'<script src="datos.js?v={ver}" defer></script>{chr(10)}<script src="{base}js/universo.js?v={ver}" defer></script>{chr(10)}')}
{submenu(base, "")}
<main id="contenido" tabindex="-1">
<header class="uni-portada">
  <div class="envoltura uni-portada-in">
    <div class="uni-portada-txt">
      <p class="uni-numero"><span>N.º 1</span> Enciclopedia del universo</p>
      <h1 class="uni-logo"><img src="{base}xunniverse/img/logo.png" alt="" width="120" height="120"><span>{NOMBRE}</span></h1>
      <div class="uni-presentacion">{present}</div>
      <div class="acciones"><a class="boton" href="personajes/">Explorar el universo</a><a class="boton linea" href="{base}xunniverse/">Jugar online</a></div>
    </div>
    <div class="uni-portada-cartas" aria-hidden="true">{"".join(f'<img src="{img_carta(f["cartas"][0], base)}" alt="" width="478" height="668">' for f in dest[:3])}</div>
  </div>
</header>

<section class="envoltura uni-buscador" aria-labelledby="t-buscar">
  <h2 class="uni-h" id="t-buscar">Buscar en el universo</h2>
  <form class="solo-js" id="buscador-uni" role="search"><label class="sr" for="b-q">Buscar personajes, lugares e historias</label>
    <input id="b-q" type="search" autocomplete="off" placeholder="Un nombre, un alias, un lugar…"></form>
  <ul class="resultados-uni" id="resultados-uni" aria-live="polite"></ul>
</section>

<section class="envoltura uni-secciones" aria-label="Secciones"><ul class="paneles">{paneles}</ul></section>

<section class="envoltura uni-indice" aria-labelledby="t-dest">
  <div class="uni-h-fila"><h2 class="uni-h" id="t-dest">{titulo_dest}</h2><a class="uni-ver" href="personajes/">Todos los personajes →</a></div>
  {f'<p class="uni-nota">{nota_dest}</p>' if nota_dest else ''}
  <ul class="cromos">{"".join(miniatura(f, base, por_id, sp) for f in dest)}</ul>
</section>

<section class="envoltura uni-indice" aria-labelledby="t-nov">
  <h2 class="uni-h" id="t-nov">Novedades</h2>
  <ul class="novedades-uni">{nov}</ul>
</section>

<section class="uni-jugar-banda" aria-labelledby="t-jugar"><div class="envoltura">
  <h2 class="uni-h" id="t-jugar">El juego de cartas</h2>
  <p>Salas online para jugar con un amigo, constructor de mazos y partidas contra la IA Kotar.</p>
  <a class="boton" href="{base}xunniverse/">Entrar al juego</a>
</div></section>
</main>
{cierre(base, ver)}"""


def datos_js(fichas, historias, por_id, carta_ficha, nodos, aristas, sp, ver):
    """Índice para el buscador, el catálogo y el mapa. Sin textos con spoiler."""
    indice = []
    for f in list(fichas.values()) + list(historias.values()):
        if f.get("spoiler"):
            texto = ""
        else:
            texto = " ".join([sp.publico(x) for x in f.get("biografia", []) + f.get("descripcion", []) + f.get("alias", [])]
                             + ([por_id[f["cartas"][0]]["ds"]] if f.get("cartas") else []) + [f.get("logline", "")])
        indice.append({"id": f["clave"], "nombre": f.get("nombre") or f.get("titulo"), "et": etiqueta(f),
                       "url": url_de(f, ""), "img": f"xunniverse/img/ORG-{f['cartas'][0]:03d}.jpg" if f.get("cartas") else "",
                       "texto": texto, "spoiler": bool(f.get("spoiler"))})
    salida = {"version": ver, "indice": indice, "cartaFicha": {str(k): url_de(fichas[v], "") for k, v in carta_ficha.items()},
              "nodos": nodos, "aristas": [a for a in aristas if not (a["spoiler"] and sp.modo == "omitir")]}
    for a in salida["aristas"]:
        if a["spoiler"]:
            a["texto"] = "Conexión con spoiler"
    return ("// Generado por herramientas/generar_universo.py. No editar.\n"
            "window.UNIVERSO = " + json.dumps(salida, ensure_ascii=False, separators=(",", ":")) + ";\n")


def main():
    ctx = cargar()
    conf, cartas, por_id, fichas, historias, cr, carta_ficha, menciones, sp = ctx
    ver = version("css/variables.css", "css/base.css", "css/componentes.css", "css/universo.css", "js/comun.js",
                  "js/universo.js", "datos/universo/config.json", "datos/universo/personajes.json",
                  "datos/universo/lugares.json", "datos/universo/historias.json", "datos/universo/cronologia.json",
                  "xunniverse/data/cards.json")
    raiz = RAIZ / CARPETA
    for sub in ("personajes", "mundos", "historias"):
        if (raiz / sub).exists():
            import shutil
            shutil.rmtree(raiz / sub)
    nodos, aristas = conexiones(fichas, historias, por_id, carta_ficha, menciones, sp)
    escribir = lambda ruta, html: ((raiz / ruta).parent.mkdir(parents=True, exist_ok=True), (raiz / ruta).write_text(re.sub(r"\n{3,}", "\n\n", html), encoding="utf-8"))  # noqa: E731

    escribir("datos.js", datos_js(fichas, historias, por_id, carta_ficha, nodos, aristas, sp, ver))
    grupos = (("personajes", [f for f in fichas.values() if f["tipo"] == "personaje"]),
              ("mundos", sorted([f for f in fichas.values() if f["tipo"] == "lugar"],
                                key=lambda f: (ORDEN_CLASES.index(f.get("clase", "lugar")) if f.get("clase", "lugar") in ORDEN_CLASES else 99, f["nombre"]))),
              ("historias", list(historias.values())))
    total = 0
    for carpeta, lista in grupos:
        for i, f in enumerate(lista):
            escribir(f"{carpeta}/{f['clave']}/index.html",
                     pagina_ficha(f, lista[i - 1] if i else None, lista[i + 1] if i + 1 < len(lista) else None, ctx, ver))
            total += 1
    escribir("index.html", pagina_portada(ctx, nodos, ver))
    escribir("personajes/index.html", pagina_indice("personajes", ctx, ver))
    escribir("mundos/index.html", pagina_indice("mundos", ctx, ver))
    escribir("entidades/index.html", pagina_entidades(ctx, ver))
    escribir("historias/index.html", pagina_historias(ctx, ver))
    escribir("cronologia/index.html", pagina_cronologia(ctx, ver))
    escribir("cartas/index.html", pagina_cartas(ver))
    mapa = pagina_mapa(nodos, aristas, ver).replace('<div id="lista-conexiones"></div>',
                                                     f'<div id="lista-conexiones">{lista_conexiones_html(nodos, aristas)}</div>')
    escribir("mapa/index.html", mapa)
    print(f"escrito {CARPETA}/: {total} fichas, {len(nodos)} nodos y {len(aristas)} conexiones en el mapa (spoilers: {sp.modo})")
    if FICHAS_SIN_INDEXAR:
        print(f"  (aviso) {len(FICHAS_SIN_INDEXAR)} fichas sin contenido canónico quedan fuera del sitemap y con noindex hasta que se completen")
    for aviso in dict.fromkeys(AVISOS_EDITOR):
        print(f"  (aviso) {aviso}")
    escribir_sitemap()
    actualizar_versiones_portada()


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
