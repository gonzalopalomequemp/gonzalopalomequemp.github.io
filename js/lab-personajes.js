/* =========================================================
   Laboratorio · Constructor de personajes.
   Varias fichas, guardado automático en localStorage («lab:personajes»).
   ========================================================= */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const form = $('pj-form'), listaEl = $('pj-lista'), estado = $('pj-estado');
  const CAMPOS = ['nombre', 'rol', 'descripcion', 'objetivo', 'necesidad', 'motivaciones', 'contradicciones', 'miedo', 'inicio', 'quiebre', 'final', 'notas'];
  const ETIQUETAS = { nombre: 'Nombre', rol: 'Rol', descripcion: 'En una línea', objetivo: 'Qué quiere', necesidad: 'Qué necesita',
    motivaciones: 'Motivaciones', contradicciones: 'Contradicciones', miedo: 'Miedo o herida', inicio: 'Al principio',
    quiebre: 'Punto de quiebre', final: 'Al final', notas: 'Notas' };
  const LISTAS = ['motivaciones', 'contradicciones'];

  let datos = Lab.leer('personajes', { actual: null, lista: [] });
  const nuevo = () => ({ id: Lab.id(), creado: new Date().toISOString(), ...Object.fromEntries(CAMPOS.map(k => [k, ''])) });
  if (!datos.lista.length) { const p = nuevo(); datos.lista.push(p); datos.actual = p.id; }
  const actual = () => datos.lista.find(p => p.id === datos.actual) || datos.lista[0];
  const nombreDe = (p) => p.nombre.trim() || 'Sin nombre';

  const guardarYa = () => Lab.guardar('personajes', datos);
  const guardar = Lab.autoguardado(guardarYa, estado);

  function pintarLista() {
    listaEl.innerHTML = '';
    datos.lista.forEach(p => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-elenco-btn';
      b.innerHTML = `<b></b><span></span>`;
      b.querySelector('b').textContent = nombreDe(p);
      b.querySelector('span').textContent = p.rol || '';
      if (p.id === actual().id) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => { datos.actual = p.id; guardarYa(); cargarFicha(); pintarLista(); form.elements.nombre.focus(); });
      li.append(b); listaEl.append(li);
    });
  }
  function cargarFicha() {
    const p = actual();
    CAMPOS.forEach(k => { form.elements[k].value = p[k] || ''; });
    $('pj-form-t').textContent = `Ficha: ${nombreDe(p)}`;
  }
  form.addEventListener('input', ev => {
    const k = ev.target.name; if (!CAMPOS.includes(k)) return;
    actual()[k] = ev.target.value;
    if (k === 'nombre' || k === 'rol') { pintarLista(); $('pj-form-t').textContent = `Ficha: ${nombreDe(actual())}`; }
    guardar();
  });
  form.addEventListener('submit', ev => ev.preventDefault());

  $('pj-nuevo').addEventListener('click', () => {
    const p = nuevo(); datos.lista.push(p); datos.actual = p.id; guardarYa(); cargarFicha(); pintarLista();
    form.elements.nombre.focus(); estado.textContent = 'Personaje nuevo creado.';
  });
  $('pj-duplicar').addEventListener('click', () => {
    const p = { ...actual(), id: Lab.id(), creado: new Date().toISOString() };
    p.nombre = p.nombre ? `${p.nombre} (copia)` : '';
    datos.lista.push(p); datos.actual = p.id; guardarYa(); cargarFicha(); pintarLista();
    estado.textContent = 'Copia creada.';
  });
  $('pj-borrar').addEventListener('click', () => {
    const i = datos.lista.indexOf(actual()); const quitado = datos.lista.splice(i, 1)[0];
    if (!datos.lista.length) datos.lista.push(nuevo());
    datos.actual = datos.lista[Math.max(0, i - 1)].id; guardarYa(); cargarFicha(); pintarLista();
    estado.textContent = `«${nombreDe(quitado)}» eliminado. `;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-mini'; b.textContent = 'Deshacer';
    b.addEventListener('click', () => {
      datos.lista = datos.lista.filter(p => CAMPOS.some(k => p[k]) || p.id === quitado.id);  // descarta la ficha vacía creada al borrar la última
      datos.lista.splice(i, 0, quitado); datos.actual = quitado.id; guardarYa(); cargarFicha(); pintarLista(); estado.textContent = 'Restaurado.';
    });
    estado.append(b);
  });

  function fichaTxt(p) {
    const lineas = [`${nombreDe(p).toUpperCase()}${p.rol ? ' · ' + p.rol : ''}`, '='.repeat(40)];
    CAMPOS.slice(2).forEach(k => {
      const v = (p[k] || '').trim(); if (!v) return;
      if (LISTAS.includes(k)) lineas.push(`\n${ETIQUETAS[k]}:\n` + v.split('\n').filter(Boolean).map(x => `  - ${x.trim()}`).join('\n'));
      else lineas.push(`\n${ETIQUETAS[k]}:\n  ${v.replace(/\n/g, '\n  ')}`);
    });
    return lineas.join('\n');
  }
  Lab.exportacion({
    herramienta: 'personajes',
    nombre: () => datos.lista.length === 1 ? nombreDe(actual()) : 'personajes',
    txt: () => 'PERSONAJES · Laboratorio creativo\n\n' + datos.lista.map(fichaTxt).join('\n\n\n') + '\n',
    json: () => datos.lista,
    importar: (lista) => {
      if (!Array.isArray(lista)) throw new Error('El archivo no tiene una lista de personajes.');
      const nuevos = lista.filter(x => x && typeof x === 'object').map(x => ({ ...nuevo(), ...Object.fromEntries(CAMPOS.map(k => [k, typeof x[k] === 'string' ? x[k] : ''])), id: Lab.id() }));
      if (!nuevos.length) return 'El archivo no tenía personajes.';
      // si la única ficha está vacía, se reemplaza
      if (datos.lista.length === 1 && !CAMPOS.some(k => datos.lista[0][k])) datos.lista = [];
      datos.lista.push(...nuevos); datos.actual = nuevos[0].id; guardarYa(); cargarFicha(); pintarLista();
      return `Se ${nuevos.length === 1 ? 'agregó 1 personaje' : `agregaron ${nuevos.length} personajes`}.`;
    }
  });

  cargarFicha(); pintarLista();
})();
