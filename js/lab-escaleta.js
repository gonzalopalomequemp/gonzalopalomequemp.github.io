/* =========================================================
   Laboratorio · Organizador de escaletas.
   Varias escaletas; escenas que se agregan, editan, eliminan (con «Deshacer»)
   y reordenan con botones (teclado y pantallas táctiles) o arrastrando con el mouse.
   Guardado en localStorage («lab:escaletas»).
   ========================================================= */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const lista = $('esc-lista'), vacio = $('esc-vacio'), resumen = $('esc-resumen');
  const sel = $('esc-sel'), titulo = $('esc-titulo'), form = $('esc-form');
  const CAMPOS = ['tipo', 'lugar', 'momento', 'resumen', 'personajes', 'duracion', 'estado', 'notas'];

  let datos = Lab.leer('escaletas', { actual: null, lista: [] });
  const nueva = (t) => ({ id: Lab.id(), titulo: t || 'Escaleta sin título', creada: new Date().toISOString(), escenas: [] });
  if (!datos.lista.length) { const e = nueva(); datos.lista.push(e); datos.actual = e.id; }
  const esc = () => datos.lista.find(x => x.id === datos.actual) || datos.lista[0];
  const guardar = () => Lab.guardar('escaletas', datos);
  const guardarTitulo = Lab.autoguardado(guardar, null);
  let editando = null;      // id de la escena abierta para editar

  const encabezado = (s) => [s.tipo, (s.lugar || 'LUGAR').toUpperCase(), s.momento ? '– ' + s.momento.toUpperCase() : ''].filter(Boolean).join(' ');
  const minutos = (s) => parseFloat(String(s.duracion).replace(',', '.')) || 0;
  const formatoMin = (m) => (Math.round(m * 10) / 10).toString().replace('.', ',');
  let aviso = (t) => { resumen.dataset.msg = t; pintarResumen(); clearTimeout(aviso.h); aviso.h = setTimeout(() => { delete resumen.dataset.msg; pintarResumen(); }, 4000); };

  function pintarResumen() {
    const e = esc(), n = e.escenas.length, m = e.escenas.reduce((a, s) => a + minutos(s), 0);
    const base = n ? `${n} ${n === 1 ? 'escena' : 'escenas'}${m ? ` · ${formatoMin(m)} min estimados` : ''}` : '';
    resumen.textContent = [resumen.dataset.msg, base].filter(Boolean).join(' — ');
  }

  function pintarSelector() {
    sel.innerHTML = '';
    datos.lista.forEach(x => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.titulo; o.selected = x.id === esc().id; sel.append(o); });
    titulo.value = esc().titulo;
  }

  function control(tag, nombre, valor, etiqueta, idBase, extra = {}) {
    const d = document.createElement('div'); d.className = 'lab-campo' + (extra.crece ? ' lab-crece' : '');
    const l = document.createElement('label'); l.htmlFor = `${idBase}-${nombre}`; l.textContent = etiqueta;
    let c;
    if (tag === 'select') { c = document.createElement('select'); extra.opciones.forEach(o => { const op = document.createElement('option'); op.textContent = o; c.append(op); }); }
    else { c = document.createElement(tag); if (tag === 'textarea') c.rows = extra.rows || 2; }
    if (extra.type) c.type = extra.type;
    if (extra.list) c.setAttribute('list', extra.list);
    c.id = `${idBase}-${nombre}`; c.name = nombre; c.value = valor ?? ''; c.autocomplete = 'off';
    d.append(l, c); return d;
  }

  function pintar() {
    const e = esc();
    lista.innerHTML = '';
    e.escenas.forEach((s, i) => {
      const li = document.createElement('li'); li.className = 'lab-escena'; li.dataset.id = s.id;
      li.draggable = editando !== s.id;
      const num = document.createElement('span'); num.className = 'lab-esc-num'; num.textContent = i + 1; num.setAttribute('aria-hidden', 'true');
      const cuerpo = document.createElement('div'); cuerpo.className = 'lab-esc-cuerpo';
      if (editando === s.id) {
        const f = document.createElement('form'); f.className = 'lab-esc-edicion'; f.setAttribute('aria-label', `Editar escena ${i + 1}`);
        const idb = 'e' + s.id.slice(0, 6);
        const fila = document.createElement('div'); fila.className = 'lab-encabezado';
        fila.append(control('select', 'tipo', s.tipo, 'Tipo', idb, { opciones: ['INT.', 'EXT.', 'INT./EXT.'] }),
          control('input', 'lugar', s.lugar, 'Lugar', idb, { crece: true }), control('input', 'momento', s.momento, 'Momento', idb, { list: 'momentos' }));
        const fila2 = document.createElement('div'); fila2.className = 'lab-dos-campos';
        fila2.append(control('input', 'duracion', s.duracion, 'Duración (min)', idb, { type: 'number' }), control('select', 'estado', s.estado, 'Estado', idb, { opciones: ['Idea', 'Escrita', 'Revisada'] }));
        f.append(fila, control('textarea', 'resumen', s.resumen, 'Qué pasa', idb, { rows: 3 }), control('input', 'personajes', s.personajes, 'Personajes', idb), fila2,
          control('textarea', 'notas', s.notas, 'Notas', idb));
        f.querySelector('[name=estado]').value = s.estado || 'Idea';
        f.querySelector('[name=tipo]').value = s.tipo || 'INT.';
        const acc = document.createElement('p'); acc.className = 'acciones';
        const ok = document.createElement('button'); ok.type = 'submit'; ok.className = 'boton chico'; ok.textContent = 'Guardar cambios';
        const no = document.createElement('button'); no.type = 'button'; no.className = 'boton linea chico'; no.textContent = 'Cancelar';
        no.addEventListener('click', () => { editando = null; pintar(); enfocar(s.id, 'editar'); });
        acc.append(ok, no); f.append(acc);
        f.addEventListener('submit', ev => {
          ev.preventDefault();
          CAMPOS.forEach(k => { if (f.elements[k]) s[k] = f.elements[k].value.trim(); });
          editando = null; guardar(); pintar(); enfocar(s.id, 'editar'); aviso(`Escena ${i + 1} actualizada.`);
        });
        cuerpo.append(f);
        setTimeout(() => f.elements.lugar.focus(), 0);
      } else {
        const h = document.createElement('h3'); h.className = 'lab-esc-enc';
        h.innerHTML = `<span class="sr">Escena ${i + 1}: </span>`; h.append(encabezado(s));
        cuerpo.append(h);
        if (s.resumen) { const p = document.createElement('p'); p.textContent = s.resumen; cuerpo.append(p); }
        const meta = [s.personajes && `Personajes: ${s.personajes}`, minutos(s) && `${formatoMin(minutos(s))} min`, s.estado].filter(Boolean);
        if (meta.length) { const m = document.createElement('p'); m.className = 'lab-meta'; m.textContent = meta.join(' · '); cuerpo.append(m); }
        if (s.notas) { const n = document.createElement('p'); n.className = 'lab-notas'; n.textContent = s.notas; cuerpo.append(n); }
      }
      const acc = document.createElement('div'); acc.className = 'lab-esc-acc'; acc.setAttribute('role', 'group'); acc.setAttribute('aria-label', `Acciones de la escena ${i + 1}`);
      const boton = (txt, accion, etiqueta, desactivado) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-mini'; b.textContent = txt; b.dataset.accion = accion;
        b.setAttribute('aria-label', etiqueta); if (desactivado) b.disabled = true; acc.append(b);
      };
      boton('↑', 'subir', `Subir la escena ${i + 1}`, i === 0);
      boton('↓', 'bajar', `Bajar la escena ${i + 1}`, i === e.escenas.length - 1);
      if (editando !== s.id) boton('Editar', 'editar', `Editar la escena ${i + 1}`);
      boton('Eliminar', 'eliminar', `Eliminar la escena ${i + 1}`);
      li.append(num, cuerpo, acc);
      lista.append(li);
    });
    vacio.hidden = e.escenas.length > 0;
    pintarResumen();
  }
  function enfocar(id, accion) {
    const b = lista.querySelector(`li[data-id="${id}"] [data-accion="${accion}"]`) || lista.querySelector(`li[data-id="${id}"] [data-accion]:not([disabled])`);
    if (b) b.focus();
  }

  lista.addEventListener('click', ev => {
    const b = ev.target.closest('[data-accion]'); if (!b) return;
    const e = esc(), id = b.closest('li').dataset.id, i = e.escenas.findIndex(s => s.id === id);
    const accion = b.dataset.accion;
    if (accion === 'subir' || accion === 'bajar') {
      const j = accion === 'subir' ? i - 1 : i + 1;
      [e.escenas[i], e.escenas[j]] = [e.escenas[j], e.escenas[i]];
      guardar(); pintar(); enfocar(id, accion);
      aviso(`Escena movida al lugar ${j + 1}.`);
    } else if (accion === 'editar') {
      editando = id; pintar();
    } else if (accion === 'eliminar') {
      const quitada = e.escenas.splice(i, 1)[0];
      if (editando === id) editando = null;
      guardar(); pintar();
      resumen.dataset.msg = `Escena ${i + 1} eliminada.`; pintarResumen();
      const d = document.createElement('button'); d.type = 'button'; d.className = 'lab-mini'; d.textContent = 'Deshacer';
      d.addEventListener('click', () => { e.escenas.splice(i, 0, quitada); delete resumen.dataset.msg; guardar(); pintar(); enfocar(quitada.id, 'editar'); });
      resumen.append(' ', d); d.focus();
    }
  });

  // Arrastrar y soltar con el mouse (los botones ↑ ↓ hacen lo mismo con teclado o pantallas táctiles)
  let arrastrada = null;
  lista.addEventListener('dragstart', ev => { const li = ev.target.closest('li'); if (!li) return; arrastrada = li.dataset.id; li.classList.add('arrastrando'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arrastrada); });
  lista.addEventListener('dragend', ev => { ev.target.closest('li')?.classList.remove('arrastrando'); lista.querySelectorAll('.sobre').forEach(x => x.classList.remove('sobre')); arrastrada = null; });
  lista.addEventListener('dragover', ev => {
    if (!arrastrada) return; ev.preventDefault();
    const li = ev.target.closest('li'); lista.querySelectorAll('.sobre').forEach(x => x !== li && x.classList.remove('sobre'));
    if (li && li.dataset.id !== arrastrada) li.classList.add('sobre');
  });
  lista.addEventListener('drop', ev => {
    ev.preventDefault();
    const li = ev.target.closest('li'); if (!li || !arrastrada || li.dataset.id === arrastrada) return;
    const e = esc(), de = e.escenas.findIndex(s => s.id === arrastrada), a = e.escenas.findIndex(s => s.id === li.dataset.id);
    const [s] = e.escenas.splice(de, 1); e.escenas.splice(a, 0, s);
    guardar(); pintar(); aviso(`Escena movida al lugar ${a + 1}.`);
  });

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const s = { id: Lab.id() };
    CAMPOS.forEach(k => { s[k] = (form.elements[k].value || '').trim(); });
    if (!s.lugar && !s.resumen) { aviso('Escribí al menos el lugar o qué pasa en la escena.'); form.elements.lugar.focus(); return; }
    esc().escenas.push(s); guardar(); pintar();
    ['lugar', 'resumen', 'personajes', 'duracion', 'notas'].forEach(k => { form.elements[k].value = ''; });
    aviso(`Escena ${esc().escenas.length} agregada.`);
    form.elements.lugar.focus();
  });

  sel.addEventListener('change', () => { datos.actual = sel.value; editando = null; guardar(); pintarSelector(); pintar(); });
  titulo.addEventListener('input', () => { esc().titulo = titulo.value || 'Escaleta sin título'; sel.selectedOptions[0].textContent = esc().titulo; guardarTitulo(); });
  $('esc-nueva').addEventListener('click', () => { const e = nueva(); datos.lista.push(e); datos.actual = e.id; guardar(); pintarSelector(); pintar(); titulo.select(); titulo.focus(); aviso('Escaleta nueva creada.'); });
  $('esc-borrar').addEventListener('click', () => {
    const e = esc(), i = datos.lista.indexOf(e);
    datos.lista.splice(i, 1);
    if (!datos.lista.length) datos.lista.push(nueva());
    datos.actual = datos.lista[Math.max(0, i - 1)].id; guardar(); pintarSelector(); pintar();
    resumen.dataset.msg = `«${e.titulo}» eliminada.`; pintarResumen();
    const d = document.createElement('button'); d.type = 'button'; d.className = 'lab-mini'; d.textContent = 'Deshacer';
    d.addEventListener('click', () => {
      datos.lista = datos.lista.filter(x => x.escenas.length || x.titulo !== 'Escaleta sin título');
      datos.lista.splice(i, 0, e); datos.actual = e.id; delete resumen.dataset.msg; guardar(); pintarSelector(); pintar();
    });
    resumen.append(' ', d);
  });

  Lab.exportacion({
    herramienta: 'escaleta',
    nombre: () => esc().titulo,
    txt: () => {
      const e = esc(), m = e.escenas.reduce((a, s) => a + minutos(s), 0);
      const cab = `ESCALETA: ${e.titulo.toUpperCase()}\n${e.escenas.length} escenas${m ? ` · ${formatoMin(m)} min estimados` : ''}\n${'='.repeat(50)}\n`;
      return cab + e.escenas.map((s, i) => [`\n${i + 1}. ${encabezado(s)}`, s.resumen && `   ${s.resumen.replace(/\n/g, '\n   ')}`,
        s.personajes && `   Personajes: ${s.personajes}`, (minutos(s) || s.estado) && `   ${[minutos(s) && formatoMin(minutos(s)) + ' min', s.estado].filter(Boolean).join(' · ')}`,
        s.notas && `   Notas: ${s.notas.replace(/\n/g, '\n          ')}`].filter(Boolean).join('\n')).join('\n') + '\n';
    },
    json: () => esc(),
    importar: (x) => {
      if (!x || !Array.isArray(x.escenas)) throw new Error('El archivo no tiene una escaleta.');
      const e = nueva(String(x.titulo || 'Escaleta importada'));
      e.escenas = x.escenas.filter(s => s && typeof s === 'object').map(s => ({ id: Lab.id(), ...Object.fromEntries(CAMPOS.map(k => [k, s[k] == null ? '' : String(s[k])])) }));
      datos.lista.push(e); datos.actual = e.id; guardar(); pintarSelector(); pintar();
      return `Escaleta «${e.titulo}» importada (${e.escenas.length} escenas).`;
    }
  });

  pintarSelector(); pintar();
})();
