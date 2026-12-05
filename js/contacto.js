/* =========================================================
   Portada · botones de cada servicio y formulario de contacto.

   El formulario NUNCA dice «enviado» si no lo envió un servicio real:
   - con un endpoint de Formspree (data-formspree en el <form>, se configura en
     datos/servicios.json), envía el mensaje y muestra la respuesta del servicio;
   - sin endpoint, arma el correo y lo abre en el programa de correo de la persona,
     que lo envía ella misma.
   Sin JavaScript el formulario igual funciona: va a Formspree o abre el correo.
   ========================================================= */
(() => {
  'use strict';
  const form = document.getElementById('form-contacto');
  if (!form) return;

  const $ = id => document.getElementById(id);
  const correo = form.dataset.correo;
  const ep = form.dataset.formspree || '';
  const endpoint = /^https:\/\/formspree\.io\/f\/[A-Za-z0-9]{6,}$/.test(ep) ? ep : '';
  const reducir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const estado = $('form-estado');
  const resumen = $('form-errores');
  const enviar = $('form-enviar');
  const textoBoton = enviar.textContent;

  // ---------------------------------------------------------------- botones de cada servicio
  document.querySelectorAll('a[data-servicio]').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault();
    $('f-servicio').value = a.dataset.servicio;
    validarCampo('servicio');
    form.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' });
    $('f-nombre').focus({ preventScroll: true });
    history.replaceState(null, '', '#contacto');
  }));

  // ---------------------------------------------------------------- validación
  const reglas = {
    nombre: v => v.trim() ? '' : 'Escribí tu nombre.',
    email: v => !v.trim() ? 'Escribí tu correo electrónico, para poder responderte.'
      : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'El correo no parece válido. Revisá que tenga la forma nombre@dominio.com.',
    servicio: v => v ? '' : 'Elegí el tipo de servicio (o «Otra consulta»).',
    descripcion: v => !v.trim() ? 'Contame brevemente de qué se trata el proyecto.'
      : v.trim().length < 20 ? 'Contame un poco más: al menos 20 caracteres.' : '',
    plazo: v => v ? '' : 'Elegí un plazo estimado (puede ser «Todavía no lo sé»).'
  };
  const etiquetas = { nombre: 'Nombre', email: 'Correo electrónico', servicio: 'Tipo de servicio', descripcion: 'Descripción del proyecto', plazo: 'Plazo estimado' };
  let intentado = false;

  function validarCampo(nombre) {
    const campo = form.elements[nombre];
    const msj = reglas[nombre](campo.value);
    const caja = $('e-' + nombre);
    if (msj) {
      campo.setAttribute('aria-invalid', 'true');
      caja.textContent = msj; caja.hidden = false;
    } else {
      campo.removeAttribute('aria-invalid');
      caja.textContent = ''; caja.hidden = true;
    }
    return msj;
  }

  Object.keys(reglas).forEach(n => {
    const campo = form.elements[n];
    campo.addEventListener('blur', () => { if (intentado) validarCampo(n); });
    campo.addEventListener(campo.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (campo.getAttribute('aria-invalid') === 'true') validarCampo(n);
    });
  });

  function validarTodo() {
    const errores = Object.keys(reglas).map(n => [n, validarCampo(n)]).filter(x => x[1]);
    if (!errores.length) { resumen.hidden = true; resumen.innerHTML = ''; return true; }
    resumen.innerHTML = '';
    const h = document.createElement('h4');
    h.textContent = errores.length === 1 ? 'Hay un campo para revisar:' : `Hay ${errores.length} campos para revisar:`;
    const ul = document.createElement('ul');
    for (const [n, msj] of errores) {
      const li = document.createElement('li'); const a = document.createElement('a');
      a.href = '#' + form.elements[n].id; a.textContent = `${etiquetas[n]}: ${msj}`;
      a.addEventListener('click', ev => { ev.preventDefault(); form.elements[n].focus(); });
      li.append(a); ul.append(li);
    }
    resumen.append(h, ul); resumen.hidden = false; resumen.focus();
    return false;
  }

  // ---------------------------------------------------------------- el mensaje
  function nombreServicio() {
    const s = $('f-servicio'); return s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '';
  }
  function asunto() { return `Consulta: ${nombreServicio()} — ${form.elements.nombre.value.trim()}`; }
  function cuerpo() {
    const f = form.elements; const pres = f.presupuesto.value.trim();
    return [`Nombre: ${f.nombre.value.trim()}`, `Correo: ${f.email.value.trim()}`, `Servicio: ${nombreServicio()}`,
      `Plazo estimado: ${f.plazo.value}`, `Presupuesto: ${pres || 'No indicado'}`, '', 'Proyecto:', f.descripcion.value.trim()].join('\n');
  }
  const enlaceCorreo = () => `mailto:${correo}?subject=${encodeURIComponent(asunto())}&body=${encodeURIComponent(cuerpo())}`;

  function mostrar(clase, nodos) {
    estado.className = 'form-estado ' + clase;
    estado.replaceChildren(...nodos);
  }
  const p = (html) => { const x = document.createElement('p'); x.innerHTML = html; return x; };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Alternativa manual: el texto del mensaje para copiar y pegar.
  function alternativaCopiar() {
    const caja = document.createElement('div'); caja.className = 'form-copia';
    const ta = document.createElement('textarea'); ta.readOnly = true; ta.id = 'form-copia-txt';
    ta.value = `Asunto: ${asunto()}\n\n${cuerpo()}`;
    const lbl = document.createElement('label'); lbl.htmlFor = ta.id; lbl.className = 'sr'; lbl.textContent = 'Texto del mensaje para copiar';
    const acc = document.createElement('p'); acc.className = 'acciones';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'boton linea chico'; b.textContent = 'Copiar el mensaje';
    const ok = document.createElement('span'); ok.setAttribute('role', 'status');
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(ta.value); ok.textContent = 'Copiado.'; }
      catch { ta.focus(); ta.select(); ok.textContent = 'Seleccioné el texto: copialo con Ctrl+C.'; }
    });
    acc.append(b, ok); caja.append(lbl, ta, acc);
    return caja;
  }

  function abrirCorreo() {
    window.location.href = enlaceCorreo();
    mostrar('', [
      p(`<b>El mensaje todavía no se envió.</b> Intenté abrir tu programa de correo con el texto ya escrito: si se abrió, revisalo y envialo desde ahí.`),
      p(`¿No se abrió nada? Copiá el mensaje y mandalo a <a href="mailto:${esc(correo)}">${esc(correo)}</a> desde tu correo.`),
      alternativaCopiar()
    ]);
  }

  async function enviarFormspree() {
    enviar.disabled = true; enviar.textContent = 'Enviando…';
    mostrar('', [p('Enviando tu consulta…')]);
    const datos = new FormData(form);
    datos.set('servicio', nombreServicio());
    datos.set('_subject', asunto());
    try {
      const r = await fetch(endpoint, { method: 'POST', body: datos, headers: { Accept: 'application/json' } });
      if (r.ok) {
        const mail = form.elements.email.value.trim();
        form.reset();
        mostrar('ok', [p(`<b>Tu consulta se envió.</b> Te voy a responder a ${esc(mail)}.`)]);
        return;
      }
      let motivo = '';
      try { const j = await r.json(); motivo = (j.errors || []).map(x => x.message).join(' '); } catch { /* sin detalle */ }
      throw new Error(motivo || `el servicio respondió con un error (${r.status})`);
    } catch (err) {
      const reintentar = document.createElement('p'); reintentar.className = 'acciones';
      const b = document.createElement('a'); b.className = 'boton linea chico'; b.href = enlaceCorreo(); b.textContent = 'Abrirlo en mi programa de correo';
      reintentar.append(b);
      mostrar('error', [
        p(`<b>No se pudo enviar la consulta</b>${err && err.message && !/fetch/i.test(err.message) ? ': ' + esc(err.message.replace(/\.?$/, '.')) : '. Revisá tu conexión.'} Tus datos siguen en el formulario: podés intentar de nuevo o escribirme directo a <a href="mailto:${esc(correo)}">${esc(correo)}</a>.`),
        reintentar
      ]);
    } finally {
      enviar.disabled = false; enviar.textContent = textoBoton;
    }
  }

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    intentado = true;
    if (!validarTodo()) { mostrar('', []); return; }
    if (form.elements._gotcha && form.elements._gotcha.value) return;   // casilla trampa para robots
    if (endpoint) enviarFormspree(); else abrirCorreo();
  });

  // Si el formulario está en la dirección (#contacto?servicio=…) se puede llegar con el servicio elegido
  const pedido = new URLSearchParams(location.search).get('servicio');
  if (pedido && [...$('f-servicio').options].some(o => o.value === pedido)) $('f-servicio').value = pedido;
})();
