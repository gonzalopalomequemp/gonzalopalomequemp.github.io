/* =========================================================
   Cuaderno de guionista.
   - Portada: buscador y filtros por categoría y etiqueta, sin recargar
     (la página funciona igual sin JavaScript: las categorías son enlaces).
   - Artículo: barra de progreso de lectura.
   Necesita cuaderno/datos.js (window.CUADERNO) solo en la portada.
   ========================================================= */
(() => {
  'use strict';

  // ---------------------------------------------------------------- progreso de lectura
  const barra = document.getElementById('cdg-progreso');
  const prosa = document.getElementById('cdg-prosa');
  if (barra && prosa) {
    let pedido = false;
    const medir = () => {
      pedido = false;
      const r = prosa.getBoundingClientRect();
      const alto = r.height - window.innerHeight * 0.6;
      const p = alto > 0 ? Math.min(1, Math.max(0, -r.top / alto)) : (r.top < window.innerHeight ? 1 : 0);
      barra.style.transform = `scaleX(${p})`;
    };
    const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(medir); } };
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('resize', pedir);
    medir();
  }

  // ---------------------------------------------------------------- portada: buscar y filtrar
  const lista = document.getElementById('cdg-lista');
  const datos = window.CUADERNO;
  if (!lista || !datos) return;

  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const porSlug = new Map(datos.map(d => [d.s, d]));
  const pajar = new Map(datos.map(d => [d.s, norm([d.t, d.st, d.cn, d.en.join(' '), d.x].join(' '))]));
  const items = [...lista.children];
  const campo = document.getElementById('cdg-q');
  const estado = document.getElementById('cdg-estado');
  const sin = document.getElementById('cdg-sin');
  const cajaTag = document.getElementById('cdg-tag');
  const chips = [...document.querySelectorAll('.cdg-cats a')];
  const p = new URLSearchParams(location.search);
  const f = { cat: p.get('categoria') || '', tag: p.get('etiqueta') || '', q: p.get('q') || '' };
  if (campo) campo.value = f.q;

  function nombreTag(slug) {
    for (const d of datos) { const i = d.e.indexOf(slug); if (i >= 0) return d.en[i]; }
    return slug;
  }

  function aplicar(cambiarUrl) {
    const terminos = norm(f.q).split(/\s+/).filter(Boolean);
    const filtrando = Boolean(f.cat || f.tag || terminos.length);
    let n = 0;
    for (const li of items) {
      const d = porSlug.get(li.dataset.slug);
      let ok = Boolean(d);
      if (ok && f.cat) ok = d.c === f.cat;
      if (ok && f.tag) ok = d.e.includes(f.tag);
      if (ok && terminos.length) { const h = pajar.get(d.s); ok = terminos.every(t => h.includes(t)); }
      // el destacado ya está arriba: en la lista solo aparece al buscar o filtrar
      if (ok && !filtrando && li.dataset.dest) ok = false;
      li.hidden = !ok;
      if (ok) n++;
    }
    chips.forEach(a => (a.dataset.cat === f.cat ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (cajaTag) {
      cajaTag.hidden = !f.tag;
      if (f.tag) {
        cajaTag.innerHTML = '';
        const t = document.createElement('span'); t.textContent = `Etiqueta: #${nombreTag(f.tag)}`;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'boton linea chico'; b.textContent = 'Quitar etiqueta';
        b.addEventListener('click', () => { f.tag = ''; aplicar(true); });
        cajaTag.append(t, b);
      }
    }
    estado.textContent = filtrando ? (n === 1 ? '1 artículo encontrado.' : `${n} artículos encontrados.`) : '';
    sin.hidden = n > 0 || !filtrando;
    if (cambiarUrl) {
      const q = new URLSearchParams();
      if (f.cat) q.set('categoria', f.cat);
      if (f.tag) q.set('etiqueta', f.tag);
      if (f.q) q.set('q', f.q);
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    }
  }

  chips.forEach(a => a.addEventListener('click', ev => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;   // abrir en otra pestaña sigue funcionando
    ev.preventDefault();
    f.cat = a.dataset.cat;
    aplicar(true);
  }));
  let espera;
  if (campo) campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => { f.q = campo.value.trim(); aplicar(true); }, 160); });
  document.getElementById('cdg-limpiar')?.addEventListener('click', () => {
    f.cat = f.tag = f.q = ''; if (campo) { campo.value = ''; campo.focus(); } aplicar(true);
  });
  aplicar(false);
  if (f.cat || f.tag || f.q) document.getElementById('rec-t')?.scrollIntoView();
})();
