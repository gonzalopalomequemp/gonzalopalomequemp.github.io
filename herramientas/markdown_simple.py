"""Conversor de Markdown a HTML para el «Cuaderno de guionista».

Solo usa la biblioteca estándar de Python 3. Cubre lo que hace falta para escribir
artículos (ver contenido/cuaderno/LEEME.md):

  ## Subtítulo / ### Subtítulo menor
  párrafos, **negrita**, *cursiva*, ~~tachado~~, `código`, [enlace](https://…)
  - listas  /  1. listas numeradas
  > cita común
  >> cita destacada            (una última línea «>> — Autor» es la firma)
  ![texto alternativo](foto.jpg "Pie de foto")        imagen sola en una línea
  ![texto alternativo](foto.jpg "Pie de foto"){ancha}  imagen más ancha que el texto
  ```guion … ```               fragmento de guion con formato de hoja
  ``` … ```                    código
  ---                          separador

El HTML que se escriba dentro del texto se muestra como texto (no se interpreta):
así un artículo nunca puede romper la página ni meter scripts.
"""
import re
from html import escape

RE_IMG_SOLA = re.compile(r'^!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)\s*(\{(ancha|completa)\})?\s*$')
RE_LISTA_UL = re.compile(r"^\s{0,3}[-*+]\s+(.*)$")
RE_LISTA_OL = re.compile(r"^\s{0,3}(\d{1,3})[.)]\s+(.*)$")
RE_TITULO = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
RE_HR = re.compile(r"^\s{0,3}([-*_])(\s*\1){2,}\s*$")
RE_CERCA = re.compile(r"^\s{0,3}(```|~~~)\s*([\w-]*)\s*$")


def slug(texto):
    import unicodedata
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t or "seccion"


def url_segura(url):
    """Solo enlaces web, de correo, internos o anclas. Nada de javascript: ni data:."""
    u = url.strip()
    if re.match(r"^(https?:|mailto:|#|/|\.{0,2}/|[\w.-]+(/|$|\.|#|\?))", u, re.I) and not re.match(r"^\s*(javascript|data|vbscript):", u, re.I):
        return u
    return "#"


class Markdown:
    """`resolver_img(src)` → (src_final, ancho, alto) para poner rutas y medidas a las imágenes."""

    def __init__(self, resolver_img=None, avisar=None):
        self.resolver_img = resolver_img or (lambda s: (s, None, None))
        self.avisar = avisar or (lambda m: None)
        self.ids = set()
        self.titulos = []          # (nivel, texto, id) para un índice si hiciera falta
        self.imagenes = []         # rutas usadas

    # ---------------------------------------------------------------- en línea
    def linea(self, t):
        guardados = []

        def guardar(html):
            guardados.append(html)
            return f"\x00{len(guardados) - 1}\x00"

        # código: se protege antes que nada
        t = re.sub(r"(`+)(.+?)\1", lambda m: guardar(f"<code>{escape(m.group(2).strip())}</code>"), t)
        # imágenes dentro de un párrafo
        def img(m):
            src, an, al = self.resolver_img(m.group(2))
            self.imagenes.append(m.group(2))
            dims = f' width="{an}" height="{al}"' if an else ""
            return guardar(f'<img src="{escape(src)}" alt="{escape(m.group(1))}"{dims} loading="lazy" decoding="async">')
        t = re.sub(r'!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+"[^"]*")?\s*\)', img, t)
        # enlaces
        def enlace(m):
            url = url_segura(m.group(2))
            externo = url.startswith(("http://", "https://"))
            titulo = f' title="{escape(m.group(3))}"' if m.group(3) else ""
            rel = ' rel="noopener"' if externo else ""
            return guardar(f'<a href="{escape(url)}"{titulo}{rel}>') + m.group(1) + guardar("</a>")
        t = re.sub(r'\[([^\]]+)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)', enlace, t)
        t = re.sub(r"<(https?://[^\s>]+)>", lambda m: guardar(f'<a href="{escape(m.group(1))}" rel="noopener">{escape(m.group(1))}</a>'), t)
        # el resto del texto se escapa
        partes = re.split(r"(\x00\d+\x00)", t)
        t = "".join(p if re.fullmatch(r"\x00\d+\x00", p) else escape(p, quote=False) for p in partes)
        t = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", t)
        t = re.sub(r"(?<![\w])__(?=\S)(.+?)(?<=\S)__(?![\w])", r"<strong>\1</strong>", t)
        t = re.sub(r"(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])", r"<em>\1</em>", t)
        t = re.sub(r"(?<![\w])_(?=\S)(.+?)(?<=\S)_(?![\w])", r"<em>\1</em>", t)
        t = re.sub(r"~~(?=\S)(.+?)(?<=\S)~~", r"<del>\1</del>", t)
        t = t.replace(" -- ", " – ").replace("...", "…")
        # saltos de línea forzados (dos espacios o \ al final) y unión de renglones
        t = re.sub(r"( {2,}|\\)\n", "<br>\n", t)
        for i, g in enumerate(guardados):
            t = t.replace(f"\x00{i}\x00", g)
        return t.strip()

    # ---------------------------------------------------------------- bloques
    def convertir(self, texto):
        lineas = texto.replace("\r\n", "\n").replace("\t", "    ").split("\n")
        return "\n".join(self._bloques(lineas))

    def _id(self, texto):
        base = slug(texto)
        i, n = base, 2
        while i in self.ids:
            i = f"{base}-{n}"
            n += 1
        self.ids.add(i)
        return i

    def _bloques(self, L):
        out, i = [], 0
        while i < len(L):
            ln = L[i]
            if not ln.strip():
                i += 1
                continue
            # bloque cercado: código o guion
            m = RE_CERCA.match(ln)
            if m:
                cerca, tipo = m.group(1), m.group(2).lower()
                j = i + 1
                cuerpo = []
                while j < len(L) and not L[j].strip().startswith(cerca):
                    cuerpo.append(L[j])
                    j += 1
                contenido = escape("\n".join(cuerpo))
                if tipo == "guion":
                    out.append(f'<figure class="cdg-guion"><pre>{contenido}</pre></figure>')
                else:
                    clase = f' class="lenguaje-{escape(tipo)}"' if tipo else ""
                    out.append(f'<pre tabindex="0"><code{clase}>{contenido}</code></pre>')
                i = j + 1
                continue
            # títulos
            m = RE_TITULO.match(ln)
            if m:
                nivel = {1: 2, 2: 2, 3: 3}.get(len(m.group(1)), 4)
                txt = m.group(2)
                ident = self._id(txt)
                self.titulos.append((nivel, txt, ident))
                out.append(f'<h{nivel} id="{ident}">{self.linea(txt)}</h{nivel}>')
                i += 1
                continue
            if RE_HR.match(ln):
                out.append('<hr>')
                i += 1
                continue
            # cita destacada (>>)
            if ln.lstrip().startswith(">>"):
                grupo = []
                while i < len(L) and L[i].lstrip().startswith(">>"):
                    grupo.append(L[i].lstrip()[2:].strip())
                    i += 1
                firma = ""
                if len(grupo) > 1 and re.match(r"^(—|--|–)\s*", grupo[-1]):
                    firma = re.sub(r"^(—|--|–)\s*", "", grupo.pop())
                parrafos = "\n".join(grupo).split("\n\n") if grupo else []
                cuerpo = "".join(f"<p>{self.linea(p)}</p>" for p in parrafos if p.strip())
                pie = f"<figcaption>— {self.linea(firma)}</figcaption>" if firma else ""
                out.append(f'<figure class="cdg-cita"><blockquote>{cuerpo}</blockquote>{pie}</figure>')
                continue
            # cita común (>)
            if ln.lstrip().startswith(">"):
                grupo = []
                while i < len(L) and (L[i].lstrip().startswith(">") and not L[i].lstrip().startswith(">>")):
                    s = L[i].lstrip()[1:]
                    grupo.append(s[1:] if s.startswith(" ") else s)
                    i += 1
                out.append("<blockquote>" + "\n".join(self._bloques(grupo)) + "</blockquote>")
                continue
            # imagen sola en una línea → figura con pie
            m = RE_IMG_SOLA.match(ln.strip())
            if m:
                alt, src_orig, pie, _, ancho = m.groups()
                src, an, al = self.resolver_img(src_orig)
                self.imagenes.append(src_orig)
                if not alt.strip():
                    self.avisar(f"la imagen «{src_orig}» no tiene texto alternativo")
                dims = f' width="{an}" height="{al}"' if an else ""
                clase = f' cdg-fig-{ancho}' if ancho else ""
                cap = f"<figcaption>{self.linea(pie)}</figcaption>" if pie else ""
                out.append(f'<figure class="cdg-fig{clase}"><img src="{escape(src)}" alt="{escape(alt)}"{dims} loading="lazy" decoding="async">{cap}</figure>')
                i += 1
                continue
            # listas
            if RE_LISTA_UL.match(ln) or RE_LISTA_OL.match(ln):
                ordenada = bool(RE_LISTA_OL.match(ln))
                patron = RE_LISTA_OL if ordenada else RE_LISTA_UL
                inicio = int(RE_LISTA_OL.match(ln).group(1)) if ordenada else 1
                items = []
                while i < len(L):
                    m = patron.match(L[i])
                    if m:
                        items.append([m.group(2) if ordenada else m.group(1)])
                        i += 1
                    elif L[i].strip() and L[i].startswith("  ") and items:
                        items[-1].append(L[i].strip())
                        i += 1
                    else:
                        break
                tag = "ol" if ordenada else "ul"
                attr = f' start="{inicio}"' if ordenada and inicio != 1 else ""
                lis = "".join(f"<li>{self.linea(chr(10).join(x))}</li>" for x in items)
                out.append(f"<{tag}{attr}>{lis}</{tag}>")
                continue
            # párrafo
            grupo = []
            while i < len(L) and L[i].strip() and not (
                    RE_TITULO.match(L[i]) or RE_CERCA.match(L[i]) or RE_HR.match(L[i]) or L[i].lstrip().startswith(">")
                    or RE_LISTA_UL.match(L[i]) or RE_LISTA_OL.match(L[i]) or RE_IMG_SOLA.match(L[i].strip())):
                grupo.append(L[i])
                i += 1
            out.append(f"<p>{self.linea(chr(10).join(grupo))}</p>")
        return out


def texto_plano(md):
    """Texto sin marcas, para contar palabras, resumir y buscar."""
    t = re.sub(r"^(```|~~~).*?^\1\s*$", " ", md, flags=re.S | re.M)
    t = re.sub(r"!\[([^\]]*)\]\([^)]*\)(\{\w+\})?", " ", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"^\s{0,3}([-*_])(\s*\1){2,}\s*$", " ", t, flags=re.M)
    t = re.sub(r"^\s*(#{1,6}|>+|[-*+]|\d+[.)])\s+", "", t, flags=re.M)
    t = re.sub(r"\*\*|~~|`|(?<!\w)[*_]+|[*_]+(?!\w)", "", t)
    return re.sub(r"\s+", " ", t).strip()
