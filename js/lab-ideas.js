/* =========================================================
   Laboratorio · Generador de ideas narrativas.
   Combina género, protagonista, objetivo y conflicto (listas en datos/laboratorio.json).
   Las ideas guardadas quedan en localStorage («lab:ideas»).
   ========================================================= */
(() => {
  'use strict';
  const L = JSON.parse(document.getElementById('lab-listas').textContent);
  const LISTAS = { genero: L.generos, protagonista: L.protagonistas, objetivo: L.objetivos, conflicto: L.conflictos };
  const SLOTS = Object.keys(LISTAS);
  const $ = (id) => document.getElementById(id);
  const form = $('ideas-form'), txt = $('idea-txt'), estado = $('idea-estado');
  const lista = $('ideas-lista'), vacio = $('ideas-vacio');
  let ideas = Lab.leer('ideas', []);

  const campo = (k) => $('i-' + k);
  const fijado = (k) => form.querySelector(`[data-fijar="${k}"]`).getAttribute('aria-pressed') === 'true';
  function otra(k) {
    const op = LISTAS[k], actual = campo(k).value;
    let v; do { v = op[Lab.azar(op.length)]; } while (op.length > 1 && v === actual);
    campo(k).value = v;
  }
  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const sinPunto = (t) => t.trim().replace(/[.\s]+$/, '');
  function componer() {
    const v = Object.fromEntries(SLOTS.map(k => [k, sinPunto(campo(k).value)]));
    if (!v.protagonista && !v.objetivo) return '';
    let t = v.genero ? `${mayus(v.genero)}. ` : '';
    t += `${mayus(v.protagonista || 'alguien')} quiere ${v.objetivo || '…'}`;
    t += v.conflicto ? `, pero ${v.conflicto}.` : '.';
    return t;
  }
  function anunciar(t) { estado.textContent = t; clearTimeout(anunciar.h); anunciar.h = setTimeout(() => { estado.textContent = ''; }, 4000); }

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    SLOTS.forEach(k => { if (!fijado(k) || !campo(k).value.trim()) otra(k); });
    txt.value = componer();
    anunciar('Nueva idea lista.');
  });
  form.addEventListener('click', ev => {
    const o = ev.target.closest('[data-otra]');
    if (o) { otra(o.dataset.otra); txt.value = componer(); return; }
    const f = ev.target.closest('[data-fijar]');
    if (f) { const on = f.getAttribute('aria-pressed') !== 'true'; f.setAttribute('aria-pressed', String(on)); f.firstChild.textContent = on ? 'Fijado' : 'Fijar'; }
  });
  form.addEventListener('input', () => { txt.value = componer(); });

  function pintar() {
    lista.innerHTML = '';
    ideas.forEach((it, i) => {
      const li = document.createElement('li');
      const p = document.createElement('p'); p.textContent = it.texto;
      const meta = document.createElement('p'); meta.className = 'lab-meta'; meta.textContent = Lab.fecha(it.fecha);
      const acc = document.createElement('p'); acc.className = 'lab-item-acc';
      const copiar = document.createElement('button'); copiar.type = 'button'; copiar.className = 'lab-mini'; copiar.textContent = 'Copiar';
      copiar.setAttribute('aria-label', `Copiar la idea ${i + 1}`);
      copiar.addEventListener('click', () => copiarTexto(it.texto));
      const borrar = document.createElement('button'); borrar.type = 'button'; borrar.className = 'lab-mini lab-peligro'; borrar.textContent = 'Eliminar';
      borrar.setAttribute('aria-label', `Eliminar la idea ${i + 1}`);
      borrar.addEventListener('click', () => {
        const quitada = ideas.splice(i, 1)[0]; Lab.guardar('ideas', ideas); pintar();
        deshacer(`Idea eliminada.`, () => { ideas.splice(i, 0, quitada); Lab.guardar('ideas', ideas); pintar(); });
      });
      acc.append(copiar, borrar); li.append(p, meta, acc); lista.append(li);
    });
    vacio.hidden = ideas.length > 0;
  }
  // Aviso con «Deshacer» en el lugar del estado (sin ventanas de confirmación)
  function deshacer(msg, fn) {
    estado.textContent = msg + ' ';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-mini'; b.textContent = 'Deshacer';
    b.addEventListener('click', () => { fn(); estado.textContent = 'Restaurada.'; });
    estado.append(b);
  }
  async function copiarTexto(t) {
    try { await navigator.clipboard.writeText(t); anunciar('Copiada.'); }
    catch (e) { txt.value = t; txt.select(); anunciar('Seleccioné el texto: copialo con Ctrl+C.'); }
  }

  $('idea-guardar').addEventListener('click', () => {
    const t = txt.value.trim();
    if (!t) { anunciar('Primero generá o escribí una idea.'); txt.focus(); return; }
    if (ideas.some(x => x.texto === t)) { anunciar('Esa idea ya está guardada.'); return; }
    ideas.unshift({ id: Lab.id(), texto: t, fecha: new Date().toISOString() });
    anunciar(Lab.guardar('ideas', ideas) ? 'Guardada en este dispositivo.' : 'No se pudo guardar en este navegador: exportala.');
    pintar();
  });
  $('idea-copiar').addEventListener('click', () => { if (txt.value.trim()) copiarTexto(txt.value.trim()); });

  Lab.exportacion({
    herramienta: 'ideas',
    nombre: () => 'mis-ideas',
    txt: () => 'MIS IDEAS · Laboratorio creativo\n\n' + (ideas.map((x, i) => `${i + 1}. ${x.texto}\n   (${Lab.fecha(x.fecha)})`).join('\n\n') || '(Sin ideas guardadas)') + '\n',
    json: () => ideas,
    importar: (datos) => {
      if (!Array.isArray(datos)) throw new Error('El archivo no tiene una lista de ideas.');
      let n = 0;
      datos.forEach(x => { if (x && typeof x.texto === 'string' && !ideas.some(y => y.texto === x.texto)) { ideas.push({ id: Lab.id(), texto: x.texto, fecha: x.fecha || new Date().toISOString() }); n++; } });
      Lab.guardar('ideas', ideas); pintar();
      return n ? `Se agregaron ${n} ${n === 1 ? 'idea' : 'ideas'}.` : 'No había ideas nuevas en el archivo.';
    }
  });

  SLOTS.forEach(otra); txt.value = componer();
  pintar();
})();
