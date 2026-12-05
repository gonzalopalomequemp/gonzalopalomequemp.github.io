#!/usr/bin/env python3
"""Arma las secciones «Servicios» y «Contacto» de la portada (index.html) desde datos/servicios.json.

Uso (desde la raíz del repositorio):
    python3 herramientas/generar_servicios.py
(también lo ejecuta herramientas/generar_sitio.py)

Reemplaza solo lo que está entre las marcas <!-- SERVICIOS:INICIO --> … <!-- SERVICIOS:FIN -->
y <!-- CONTACTO:INICIO --> … <!-- CONTACTO:FIN --> de index.html. El resto de la portada no se toca.

- Preguntas frecuentes: se publican solo las que tienen respuesta y "aprobada": true.
- Formulario: si "formspree" tiene un endpoint válido (https://formspree.io/f/…), el formulario envía
  los mensajes por Formspree. Si está vacío, NO envía nada: arma un correo en el programa de correo
  de quien escribe (mailto). Nunca se muestra un «mensaje enviado» sin un servicio configurado.
Solo usa la biblioteca estándar de Python.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import RAIZ, e  # noqa: E402

DATOS = RAIZ / "datos" / "servicios.json"
INDICE = RAIZ / "index.html"
RE_FORMSPREE = re.compile(r"^https://formspree\.io/f/[A-Za-z0-9]{6,}$")
AVISO = "generado por herramientas/generar_servicios.py desde datos/servicios.json: no editar a mano"


def ld(datos):
    return ('<script type="application/ld+json">\n'
            + json.dumps(datos, ensure_ascii=False, indent=1).replace("</", "<\\/") + "\n</script>")


def bloque_servicios(d):
    s = d["servicios"]
    indice = "".join(
        f'<li><a href="#servicio-{x["id"]}"><span aria-hidden="true">{n:02d}</span> {e(x["nombre"])}</a></li>'
        for n, x in enumerate(s["lista"], 1))
    fichas = []
    for n, x in enumerate(s["lista"], 1):
        entregables = "".join(f"<li>{e(t)}</li>" for t in x["entregables"])
        fichas.append(f"""
      <article class="srv" id="servicio-{x['id']}" aria-labelledby="srv-{x['id']}-t">
        <header class="srv-cab">
          <p class="srv-num">ESC. {n:02d}</p>
          <h3 class="srv-t" id="srv-{x['id']}-t">{e(x['nombre'])}</h3>
          <p class="srv-resumen">{e(x['resumen'])}</p>
          <p class="srv-cta"><a class="boton" href="#contacto" data-servicio="{x['id']}">{e(x['cta'])}<span class="sr"> (escribime sobre {e(x['nombre'].lower())})</span></a></p>
        </header>
        <dl class="srv-datos">
          <div><dt>Qué resuelve</dt><dd>{e(x['problema'])}</dd></div>
          <div><dt>Para quién es</dt><dd>{e(x['para_quien'])}</dd></div>
          <div><dt>Entregables posibles</dt><dd><ul>{entregables}</ul></dd></div>
          <div><dt>Cómo se trabaja</dt><dd>{e(x['proceso'])}</dd></div>
        </dl>
      </article>""")
    pasos = "".join(f"""
        <li class="paso"><p class="paso-rot">{e(p['rotulo'])}</p><h4>{e(p['titulo'])}</h4><p>{e(p['texto'])}</p></li>"""
                    for p in d["como_trabajo"]["pasos"])
    aprobadas = [q for q in d["preguntas"]["lista"] if q.get("aprobada") is True and q.get("respuesta", "").strip()]
    faq = ""
    if aprobadas:
        def respuesta(texto):
            return "".join("<p>" + e(p.strip()) + "</p>" for p in texto.split("\n\n") if p.strip())
        items = "".join(
            '\n        <details class="faq-item"><summary>' + e(q["pregunta"]) + '</summary><div class="faq-r">'
            + respuesta(q["respuesta"]) + "</div></details>" for q in aprobadas)
        faq_ld = ld({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q["pregunta"], "acceptedAnswer": {"@type": "Answer", "text": q["respuesta"]}}
            for q in aprobadas]})
        faq = f"""
    <div class="srv-faq" aria-labelledby="faq-t">
      <h3 class="bloque-t" id="faq-t">{e(d['preguntas']['titulo'])}</h3>
      <div class="faq-lista">{items}
      </div>
      {faq_ld}
    </div>"""
    return f"""<!-- SERVICIOS:INICIO ({AVISO}) -->
<section class="seccion" id="servicios" aria-labelledby="servicios-t">
  <div class="envoltura">
    <p class="slug">{e(s['rotulo'])}</p>
    <h2 class="titulo" id="servicios-t">{e(s['titulo'])}</h2>
    <p class="intro junta">{e(s['intro'])}</p>
    <nav class="srv-indice" aria-label="Servicios"><ol>{indice}</ol></nav>
    <div class="srv-lista">{"".join(fichas)}
    </div>
    <div class="srv-proceso" aria-labelledby="proceso-t">
      <h3 class="bloque-t" id="proceso-t">{e(d['como_trabajo']['titulo'])}</h3>
      <ol class="pasos">{pasos}
      </ol>
    </div>{faq}
    <p class="cta-servicios"><a class="boton" href="#contacto">Escribime para cotizar</a></p>
  </div>
</section>
<!-- SERVICIOS:FIN -->"""


def bloque_contacto(d):
    c = d["contacto"]
    correo = c["correo"]
    endpoint = c.get("formspree", "").strip()
    if endpoint and not RE_FORMSPREE.match(endpoint):
        print(f"  aviso: «{endpoint}» no parece un endpoint de Formspree (https://formspree.io/f/…). "
              "El formulario sigue usando el correo (mailto).")
        endpoint = ""
    opciones = "".join(f'<option value="{x["id"]}">{e(x["nombre"])}</option>' for x in d["servicios"]["lista"])
    plazos = "".join(f"<option>{e(p)}</option>" for p in c["plazos"])
    redes = "\n".join(
        f'      <li><a href="{e(r["url"])}" target="_blank" rel="noopener">{e(r["nombre"])}<span class="sr"> (se abre en otra pestaña)</span></a></li>'
        for r in c["redes"])
    if endpoint:
        accion = f'action="{e(endpoint)}" method="post" data-formspree="{e(endpoint)}"'
        boton = "Enviar consulta"
        como = ("El mensaje se envía a través de Formspree, un servicio externo de formularios. "
                f"También podés escribirme directo a {e(correo)}.")
    else:
        # Sin servicio configurado: sin JavaScript, el navegador abre el correo; con JavaScript, se arma un mensaje prolijo.
        accion = f'action="mailto:{e(correo)}" method="post" enctype="text/plain"'
        boton = "Preparar el correo"
        como = ("Al tocar el botón se abre tu programa de correo con el mensaje ya escrito. "
                "Revisalo y envialo desde ahí: esta página no envía mensajes por su cuenta.")
    mailto = f"mailto:{correo}?subject=Consulta%20desde%20la%20web"
    return f"""<!-- CONTACTO:INICIO ({AVISO}) -->
<section class="seccion contacto" id="contacto" aria-labelledby="contacto-t">
  <div class="envoltura contacto-grilla">
    <div class="contacto-datos">
      <p class="slug">{e(c['rotulo'])}</p>
      <h2 class="titulo" id="contacto-t">{e(c['titulo'])}</h2>
      <p class="intro">{e(c['intro'])}</p>
      <p class="mail" id="mail">{e(correo).replace("@", "@<wbr>")}</p>
      <p class="contacto-acciones"><button class="boton" id="copiar" type="button">Copiar mail</button> <a class="boton linea" href="{e(mailto)}">Escribir un correo</a> <span class="copiado" id="copiado" role="status"></span></p>
      <ul class="redes">
{redes}
      </ul>
    </div>

    <div class="hoja-form">
      <form class="form-contacto" id="form-contacto" {accion} data-correo="{e(correo)}" novalidate aria-labelledby="form-t" aria-describedby="form-nota">
        <p class="form-rot" aria-hidden="true">FADE IN:</p>
        <h3 class="form-t" id="form-t">Contame tu proyecto</h3>
        <p class="form-nota" id="form-nota">Los campos marcados con <span aria-hidden="true">*</span><span class="sr">asterisco</span> son obligatorios.</p>
        <div class="form-errores" id="form-errores" tabindex="-1" hidden></div>

        <div class="campo-f">
          <label for="f-nombre">Nombre <span class="obl" aria-hidden="true">*</span></label>
          <input id="f-nombre" name="nombre" type="text" autocomplete="name" required maxlength="120" aria-describedby="e-nombre">
          <p class="f-error" id="e-nombre" hidden></p>
        </div>
        <div class="campo-f">
          <label for="f-email">Correo electrónico <span class="obl" aria-hidden="true">*</span></label>
          <input id="f-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="160" aria-describedby="e-email">
          <p class="f-error" id="e-email" hidden></p>
        </div>
        <div class="campo-f">
          <label for="f-servicio">Tipo de servicio <span class="obl" aria-hidden="true">*</span></label>
          <select id="f-servicio" name="servicio" required aria-describedby="e-servicio">
            <option value="">Elegí una opción</option>{opciones}<option value="otra">Otra consulta</option>
          </select>
          <p class="f-error" id="e-servicio" hidden></p>
        </div>
        <div class="campo-f">
          <label for="f-descripcion">Descripción del proyecto <span class="obl" aria-hidden="true">*</span></label>
          <p class="f-ayuda" id="a-descripcion">¿De qué se trata, en qué etapa está y qué necesitás?</p>
          <textarea id="f-descripcion" name="descripcion" rows="6" required minlength="20" maxlength="4000" aria-describedby="a-descripcion e-descripcion"></textarea>
          <p class="f-error" id="e-descripcion" hidden></p>
        </div>
        <div class="campo-f">
          <label for="f-plazo">Plazo estimado <span class="obl" aria-hidden="true">*</span></label>
          <select id="f-plazo" name="plazo" required aria-describedby="e-plazo">
            <option value="">Elegí una opción</option>{plazos}
          </select>
          <p class="f-error" id="e-plazo" hidden></p>
        </div>
        <div class="campo-f">
          <label for="f-presupuesto">Presupuesto <span class="opc">(opcional)</span></label>
          <p class="f-ayuda" id="a-presupuesto">Si tenés un monto o un rango en mente, ayuda a armar la propuesta.</p>
          <input id="f-presupuesto" name="presupuesto" type="text" maxlength="120" aria-describedby="a-presupuesto">
        </div>
        <div class="f-trampa" aria-hidden="true"><label for="f-trampa">No completar este campo</label><input id="f-trampa" name="_gotcha" type="text" tabindex="-1" autocomplete="off"></div>

        <p class="form-como" id="form-como">{como}</p>
        <p class="form-botones"><button class="boton" type="submit" id="form-enviar">{boton}</button></p>
        <div class="form-estado" id="form-estado" role="status" aria-live="polite"></div>
      </form>
    </div>
  </div>
</section>
<!-- CONTACTO:FIN -->"""


def reemplazar(html, nombre, nuevo):
    patron = re.compile(rf"<!-- {nombre}:INICIO.*?<!-- {nombre}:FIN -->", re.S)
    if not patron.search(html):
        raise SystemExit(f"No encuentro las marcas <!-- {nombre}:INICIO … {nombre}:FIN --> en index.html.")
    return patron.sub(lambda m: nuevo, html, count=1)


def main():
    d = json.loads(DATOS.read_text(encoding="utf-8"))
    html = INDICE.read_text(encoding="utf-8")
    nuevo = reemplazar(html, "SERVICIOS", bloque_servicios(d))
    nuevo = reemplazar(nuevo, "CONTACTO", bloque_contacto(d))
    aprobadas = sum(1 for q in d["preguntas"]["lista"] if q.get("aprobada") is True and q.get("respuesta", "").strip())
    pendientes = len(d["preguntas"]["lista"]) - aprobadas
    if nuevo != html:
        INDICE.write_text(nuevo, encoding="utf-8")
    modo = "Formspree" if RE_FORMSPREE.match(d["contacto"].get("formspree", "").strip()) else "correo (mailto)"
    print(f"Servicios y Contacto actualizados: {len(d['servicios']['lista'])} servicios, "
          f"{aprobadas} pregunta(s) publicada(s), {pendientes} sin aprobar; formulario por {modo}.")


if __name__ == "__main__":
    import proteccion  # no pisar ediciones manuales en archivos generados
    proteccion.exigir(sys.argv)
    main()
    proteccion.registrar()
