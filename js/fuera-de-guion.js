/* Fuera de guion: catálogo (búsqueda, filtros, orden, vista, enlaces compartibles,
   carga incremental) y recomendación al azar. Los datos vienen de fuera-de-guion/datos.js,
   que se genera a partir de descubrimientos.js. */
(function () {
  'use strict';
  const D = window.FDG;
  if (!D) return;
  const script = document.currentScript;
  const RAIZ = new URL('../', script ? script.src : location.href).href; // raíz del sitio
  const VALORES = D.valores;

  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Ignora mayúsculas y tildes: «película» = «PELICULA».
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const items = D.items.map(it => Object.assign({}, it, {
    _h: norm([it.titulo, it.autor, it.anio, it.tipo, it.mesNombre, it.texto].join(' ')),
    _t: norm(it.titulo).replace(/^[^a-z0-9]+/, '')
  }));

  const enlace = it => it.slug ? `${RAIZ}fuera-de-guion/resenas/${it.slug}/` : '';
  function valoracion(it) {
    const v = VALORES[it.nota];
    return v ? `<span class="val" role="img" aria-label="Valoración: ${v[1]}" title="${v[1]}">${v[0]}</span>`
             : '<span class="val sin">Sin valorar</span>';
  }
  function tapa(it) {
    let img = '';
    if (it.portada) {
      const src = /^https:\/\//.test(it.portada.src) ? it.portada.src : RAIZ + it.portada.src;
      img = `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`;
    }
    return `<div class="tapa cat-${it.cat}" aria-hidden="true"><span class="tapa-cat">${esc(it.tipo)}</span>` +
      `<span class="tapa-tit">${esc(it.titulo)}</span><span class="tapa-pie">${esc(it.anio || it.autor)}</span>${img}</div>`;
  }
  function tarjeta(it, extra) {
    const href = enlace(it);
    const tit = href ? `<a href="${href}">${esc(it.titulo)}</a>` : esc(it.titulo);
    const meta = [it.autor, it.anio].filter(Boolean).map(esc).join(' · ');
    return `<li class="obra-fdg${href ? ' con-enlace' : ''}">${tapa(it)}<div class="obra-info">` +
      `<p class="obra-kicker">${esc(it.tipo)} <span>#${esc(it.n)}</span></p><h3 class="obra-tit">${tit}</h3>` +
      (meta ? `<p class="obra-meta">${meta}</p>` : '') +
      `<p class="obra-pie">${valoracion(it)}<span class="obra-mes">${esc(it.mesNombre)}</span>` +
      (href ? '<span class="con-resena">Reseña</span>' : '') + '</p>' + (extra || '') + '</div></li>';
  }

  // =================================================== Catálogo
  const form = document.getElementById('controles');
  if (form) {
    const POR_PAGINA = +form.dataset.porPagina || 24;
    const lista = document.getElementById('resultados');
    const cuenta = document.getElementById('cuenta');
    const mas = document.getElementById('mostrar-mas');
    const sinRes = document.getElementById('sin-res');
    const limpiar = document.getElementById('limpiar');
    const copiar = document.getElementById('copiar-busqueda');
    const estado = document.getElementById('estado-busqueda');
    const botonesVista = document.querySelectorAll('.vista button');
    const campos = ['q', 'categoria', 'valoracion', 'anio', 'mes', 'orden'];
    const POR_DEFECTO = { orden: 'recientes', vista: 'grilla' };
    let resultado = [], mostrados = 0, vista = 'grilla';

    // Estado inicial desde la dirección: así un enlace compartido abre la misma búsqueda.
    const p = new URLSearchParams(location.search);
    campos.forEach(c => {
      const el = form.elements[c];
      const v = p.get(c);
      if (el && v != null && (el.tagName !== 'SELECT' || [...el.options].some(o => o.value === v))) el.value = v;
    });
    form.elements.resenas.checked = p.get('resenas') === '1';
    if (p.get('vista') === 'lista') vista = 'lista';

    function filtros() {
      const f = {};
      campos.forEach(c => { f[c] = form.elements[c].value.trim(); });
      f.resenas = form.elements.resenas.checked;
      return f;
    }
    function filtrar(f) {
      const palabras = norm(f.q).split(/\s+/).filter(Boolean);
      const r = items.filter(it =>
        (!f.categoria || it.cat === f.categoria) &&
        (!f.valoracion || (f.valoracion === 'sin' ? it.nota == null : String(it.nota) === f.valoracion)) &&
        (!f.anio || it.anios.includes(+f.anio)) &&
        (!f.mes || it.mes === f.mes) &&
        (!f.resenas || it.slug) &&
        palabras.every(w => it._h.includes(w)));
      const fecha = (a, b) => a.mi - b.mi || a.pos - b.pos;
      const orden = {
        recientes: fecha,
        antiguos: (a, b) => b.mi - a.mi || a.pos - b.pos,
        titulo: (a, b) => a._t.localeCompare(b._t, 'es') || fecha(a, b),
        valoracion: (a, b) => (b.nota == null ? -1 : b.nota) - (a.nota == null ? -1 : a.nota) || fecha(a, b)
      }[f.orden] || fecha;
      return r.sort(orden);
    }
    function guardarEnDireccion(f) {
      const q = new URLSearchParams();
      campos.forEach(c => { if (f[c] && f[c] !== POR_DEFECTO[c]) q.set(c, f[c]); });
      if (f.resenas) q.set('resenas', '1');
      if (vista !== POR_DEFECTO.vista) q.set('vista', vista);
      const s = q.toString();
      history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
      limpiar.hidden = !campos.some(c => f[c] && f[c] !== POR_DEFECTO[c]) && !f.resenas;
    }
    function contar() {
      const total = resultado.length;
      cuenta.textContent = total
        ? `Mostrando ${Math.min(mostrados, total)} de ${total} ${total === 1 ? 'resultado' : 'resultados'}`
        : 'Sin resultados';
      const resto = total - mostrados;
      mas.hidden = resto <= 0;
      mas.textContent = `Mostrar más (${Math.min(resto, POR_PAGINA)} de ${resto})`;
    }
    function pintar() {
      const f = filtros();
      resultado = filtrar(f);
      mostrados = Math.min(POR_PAGINA, resultado.length);
      lista.innerHTML = resultado.slice(0, mostrados).map(it => tarjeta(it)).join('');
      sinRes.hidden = resultado.length > 0;
      contar();
      guardarEnDireccion(f);
    }
    mas.addEventListener('click', () => {
      const desde = mostrados;
      mostrados = Math.min(mostrados + POR_PAGINA, resultado.length);
      lista.insertAdjacentHTML('beforeend', resultado.slice(desde, mostrados).map(it => tarjeta(it)).join(''));
      contar();
      // El foco pasa al primer elemento nuevo para seguir leyendo con teclado.
      const primero = lista.children[desde];
      if (primero) { primero.tabIndex = -1; primero.focus(); }
    });
    function ponerVista(v) {
      vista = v;
      lista.classList.toggle('grilla', v === 'grilla');
      lista.classList.toggle('lista', v === 'lista');
      botonesVista.forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === v));
    }
    botonesVista.forEach(b => b.addEventListener('click', () => { ponerVista(b.dataset.vista); guardarEnDireccion(filtros()); }));
    let espera;
    form.addEventListener('input', e => {
      clearTimeout(espera);
      espera = setTimeout(pintar, e.target.type === 'search' ? 180 : 0);
    });
    form.addEventListener('submit', e => { e.preventDefault(); pintar(); });
    limpiar.addEventListener('click', () => {
      form.reset();
      form.elements.orden.value = 'recientes';
      pintar();
      form.elements.q.focus();
    });
    copiar.hidden = false;
    copiar.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.href); estado.textContent = 'Enlace copiado: abre esta misma búsqueda.'; }
      catch (err) { estado.textContent = 'Copiá la dirección de la barra del navegador: ya incluye los filtros.'; }
      setTimeout(() => { estado.textContent = ''; }, 5000);
    });
    ponerVista(vista);
    pintar();
  }

  // =================================================== Recomendación al azar
  const azar = document.getElementById('azar-form');
  if (azar) {
    const salida = document.getElementById('azar-resultado');
    const boton = azar.querySelector('button[type="submit"]');
    let ultimo = null;
    azar.hidden = false;
    azar.addEventListener('submit', e => {
      e.preventDefault();
      const cat = document.getElementById('azar-cat').value;
      const conResena = document.getElementById('azar-resena').checked;
      let pozo = items.filter(it => (it.nota === 5 || it.nota === 4) && (!cat || it.cat === cat) && (!conResena || it.slug));
      if (pozo.length > 1) pozo = pozo.filter(it => it.id !== ultimo);
      if (!pozo.length) { salida.innerHTML = '<p class="fdg-txt">No hay nada con esa combinación. Probá otra.</p>'; return; }
      const it = pozo[Math.floor(Math.random() * pozo.length)];
      ultimo = it.id;
      let extra = '';
      if (it.texto) {
        const t = it.texto.split('\n')[0];
        extra = `<p class="extracto">${esc(t.length > 240 ? t.slice(0, 240).replace(/\s+\S*$/, '') + '…' : t)}</p>`;
      }
      salida.innerHTML = `<p class="fdg-rot">Te recomiendo</p><ul class="obras">${tarjeta(it, extra)}</ul>`;
      boton.textContent = 'Recomendame otra';
    });
  }
})();
