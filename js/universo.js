/* =========================================================
   Portal Xunniverse (/universo/): filtros y buscador de la enciclopedia,
   buscador global, catálogo de cartas y mapa de conexiones.
   Las cartas se leen del juego (xunniverse/data/cards.json) en modo solo lectura.
   ========================================================= */
(function () {
  'use strict';
  const script = document.currentScript;
  const RAIZ = new URL('../', script ? script.src : location.href).href;
  const U = window.UNIVERSO || null;
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const TIPOS = { P: 'Personaje', U: 'Ubicación', O: 'Objeto' };
  const img = id => `${RAIZ}xunniverse/img/ORG-${String(id).padStart(3, '0')}.jpg`;
  // versiones WebP de las cartas (las crea herramientas/optimizar_imagenes.py en img/opt/)
  const webp = id => { const n = `${RAIZ}img/opt/xunniverse/img/ORG-${String(id).padStart(3, '0')}`; return `${n}-320.webp 320w, ${n}-478.webp 478w`; };

  // =================================================== Índices con filtros (personajes, mundos)
  const formIndice = document.querySelector('form[data-filtro-de="indice"]');
  if (formIndice) {
    const items = [...document.querySelectorAll('#indice > li')];
    const cuenta = document.getElementById('cuenta-indice'), vacio = document.getElementById('indice-vacio');
    const campos = [...formIndice.elements].filter(el => el.name);
    const p = new URLSearchParams(location.search);
    campos.forEach(el => { const v = p.get(el.name); if (v != null) el.value = v; });
    const filtrar = () => {
      const q = norm(formIndice.elements.q.value).split(/\s+/).filter(Boolean);
      let n = 0;
      items.forEach(li => {
        const ok = campos.every(el => {
          if (!el.value || el.name === 'q') return true;
          const d = li.dataset[el.name] || '';
          return el.name === 'historias' ? d.split(' ').includes(el.value) : d === el.value;
        }) && q.every(w => norm(li.dataset.buscar).includes(w));
        li.hidden = !ok; if (ok) n += 1;
      });
      cuenta.textContent = `${n} de ${items.length} fichas`;
      vacio.hidden = n > 0;
      const s = new URLSearchParams(); campos.forEach(el => { if (el.value) s.set(el.name, el.value); });
      history.replaceState(null, '', location.pathname + (s.toString() ? '?' + s : ''));
    };
    let t; formIndice.addEventListener('input', () => { clearTimeout(t); t = setTimeout(filtrar, 120); });
    formIndice.addEventListener('submit', e => e.preventDefault());
    formIndice.hidden = false; filtrar();
  }

  // =================================================== Buscador global (portada)
  const buscador = document.getElementById('buscador-uni');
  if (buscador && U) {
    const salida = document.getElementById('resultados-uni');
    const base = U.indice.map(x => Object.assign({ _h: norm(x.nombre + ' ' + x.et + ' ' + x.texto) }, x));
    buscador.hidden = false;
    buscador.addEventListener('submit', e => e.preventDefault());
    buscador.addEventListener('input', () => {
      const q = norm(buscador.querySelector('input').value).split(/\s+/).filter(Boolean);
      if (!q.length) { salida.innerHTML = ''; return; }
      const r = base.filter(x => q.every(w => x._h.includes(w)))
        .sort((a, b) => (norm(b.nombre).startsWith(q[0]) - norm(a.nombre).startsWith(q[0])) || a.nombre.localeCompare(b.nombre, 'es'));
      salida.innerHTML = r.length ? r.slice(0, 12).map(x => `<li><a href="${RAIZ}${x.url}">${x.img ? `<img src="${RAIZ}${x.img}" alt="" width="44" height="61" loading="lazy">` : '<span></span>'}<span><b>${esc(x.nombre)}</b><small>${esc(x.et)}</small></span></a></li>`).join('')
        + (r.length > 12 ? `<li class="uni-nota">Y ${r.length - 12} más. Afiná la búsqueda.</li>` : '')
        : '<li class="uni-nota">No encontré nada con eso.</li>';
    });
  }

  // =================================================== Catálogo de cartas (solo lectura del juego)
  const lista = document.getElementById('cartas');
  if (lista) {
    const form = document.getElementById('filtros-cartas');
    const cuenta = document.getElementById('cuenta-cartas'), mas = document.getElementById('mas-cartas');
    const dlg = document.getElementById('visor-carta'), cuerpo = document.getElementById('vc-cuerpo');
    const POR = 36;
    let todas = [], res = [], vistos = 0, actual = -1, disparador = null;
    const fichaDe = id => U && U.cartaFicha[String(id)] ? RAIZ + U.cartaFicha[String(id)] : '';

    function detalle(c) {
      const filas = [['Tipo', TIPOS[c.t]], ['Clase', c.cl], ['Afinidad', c.af.join(', ')], ['Minerales', c.mt.join(', ')], ['Coste', c.c],
        ['Al bajarla a Minerales', c.m ? '+' + c.m : ''], ['Ataque', c.a], ['Defensa', c.d], ['Rareza', c.r]]
        .filter(f => f[1] !== null && f[1] !== undefined && f[1] !== '');
      const fx = c.fx.split('\n').filter(x => x.trim()).map(x => `<li>${esc(x.replace(/^•\s*/, ''))}</li>`).join('');
      const ficha = fichaDe(c.id);
      return `<article class="carta-ficha"><span class="carta-img"><img src="${img(c.id)}" alt="Carta «${esc(c.n)}»" width="478" height="668"></span><div>
        <h2 class="carta-nombre" id="vc-nombre">${esc(c.n)}</h2><dl class="carta-datos">${filas.map(f => `<dt>${f[0]}</dt><dd>${esc(f[1])}</dd>`).join('')}</dl>
        ${fx ? `<h3 class="carta-sub">Efecto</h3><ul class="carta-efecto">${fx}</ul>` : ''}${c.ds ? `<p class="carta-ds">${esc(c.ds)}</p>` : ''}
        <p class="carta-links">${ficha ? `<a href="${ficha}">Ver su ficha en la enciclopedia</a> · ` : ''}<a href="${RAIZ}xunniverse/">Jugar con esta carta</a></p></div></article>`;
    }
    function abrir(i) {
      actual = i; const c = res[i];
      document.getElementById('vc-num').textContent = `Carta N.º ${String(c.id).padStart(3, '0')} · ${i + 1} de ${res.length}`;
      cuerpo.innerHTML = detalle(c);
      const q = new URLSearchParams(location.search); q.set('carta', c.id);
      history.replaceState(null, '', location.pathname + '?' + q);
      if (!dlg.open) dlg.showModal();
    }
    function pintar(reiniciar) {
      if (reiniciar) { vistos = 0; lista.innerHTML = ''; }
      const desde = vistos; vistos = Math.min(res.length, vistos + POR);
      lista.insertAdjacentHTML('beforeend', res.slice(desde, vistos).map((c, k) => `<li><button type="button" data-i="${desde + k}"><span class="sr">Ver la carta </span>
        <picture><source type="image/webp" srcset="${webp(c.id)}" sizes="auto, (max-width: 700px) 45vw, 220px"><img src="${img(c.id)}" alt="" width="478" height="668" loading="lazy" decoding="async"></picture><b>${esc(c.n)}</b><small>${TIPOS[c.t]}${c.af.length ? ' · ' + esc(c.af.join(', ')) : ''}${c.r ? ' · ' + esc(c.r) : ''}</small></button></li>`).join(''));
      cuenta.textContent = res.length ? `Mostrando ${vistos} de ${res.length} cartas` : 'Ninguna carta cumple esos filtros.';
      mas.hidden = vistos >= res.length;
      mas.textContent = `Mostrar más (${Math.min(POR, res.length - vistos)} de ${res.length - vistos})`;
      if (!reiniciar && lista.children[desde]) lista.children[desde].querySelector('button').focus();
    }
    function filtrar() {
      const f = Object.fromEntries([...form.elements].filter(e => e.name).map(e => [e.name, e.value]));
      const q = norm(f.q).split(/\s+/).filter(Boolean);
      res = todas.filter(c => (!f.tipo || c.t === f.tipo) && (!f.afinidad || (f.afinidad === 'Sin afinidad' ? !c.af.length : c.af.includes(f.afinidad)))
        && (!f.rareza || c.r === f.rareza) && (!f.clase || c.cl === f.clase) && q.every(w => c._h.includes(w)));
      const s = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => { if (v) s.set(k, v); });
      history.replaceState(null, '', location.pathname + (s.toString() ? '?' + s : ''));
      pintar(true);
    }
    fetch(RAIZ + 'xunniverse/data/cards.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => {
      todas = data.slice().sort((a, b) => a.id - b.id).map(c => Object.assign({ _h: norm([c.n, c.fx, c.ds, TIPOS[c.t], c.af.join(' '), c.r].join(' ')) }, c));
      const opc = (el, vals) => el.insertAdjacentHTML('beforeend', vals.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''));
      opc(form.elements.afinidad, [...new Set(todas.flatMap(c => c.af))].sort().concat('Sin afinidad'));
      opc(form.elements.rareza, ['Normal', 'Rara', 'SuperRara', 'UltraRara'].filter(r => todas.some(c => c.r === r)));
      const p = new URLSearchParams(location.search);
      [...form.elements].filter(e => e.name).forEach(el => { const v = p.get(el.name); if (v != null) el.value = v; });
      form.hidden = false;
      filtrar();
      const pedida = +p.get('carta');
      if (pedida) { const i = res.findIndex(c => c.id === pedida); if (i >= 0) abrir(i); }
    }).catch(() => { cuenta.innerHTML = `No pude leer las cartas del juego. Podés verlas en <a href="${RAIZ}xunniverse/">la mesa online</a>.`; });
    let t; form.addEventListener('input', () => { clearTimeout(t); t = setTimeout(filtrar, 150); });
    form.addEventListener('submit', e => e.preventDefault());
    mas.addEventListener('click', () => pintar(false));
    lista.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { disparador = b; abrir(+b.dataset.i); } });
    document.getElementById('vc-cerrar').addEventListener('click', () => dlg.close());
    document.getElementById('vc-ant').addEventListener('click', () => abrir((actual - 1 + res.length) % res.length));
    document.getElementById('vc-sig').addEventListener('click', () => abrir((actual + 1) % res.length));
    dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') abrir((actual - 1 + res.length) % res.length); if (e.key === 'ArrowRight') abrir((actual + 1) % res.length); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      const q = new URLSearchParams(location.search); q.delete('carta');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
      if (disparador) disparador.focus();
    });
  }

  // =================================================== Mapa de conexiones
  const lienzo = document.getElementById('mapa');
  if (lienzo && U && U.nodos.length) {
    const N = U.nodos, A = U.aristas, por = Object.fromEntries(N.map(n => [n.id, n]));
    const vec = Object.fromEntries(N.map(n => [n.id, []]));
    A.forEach(a => { vec[a.a].push(a); vec[a.b].push(a); });
    const foco = document.getElementById('m-foco'), tipoSel = document.getElementById('m-tipo');
    const estado = document.getElementById('mapa-estado');
    const ordenados = N.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    foco.insertAdjacentHTML('beforeend', ordenados.map(n => `<option value="${esc(n.id)}">${esc(n.nombre)} (${vec[n.id].length})</option>`).join(''));
    document.getElementById('mapa-controles').hidden = false;
    const forma = (n, x, y, r) => {
      const c = `forma n-${n.tipo}`;
      if (n.tipo === 'entidad') return `<path class="${c}" d="M${x} ${y - r * 1.3}L${x + r * 1.3} ${y}L${x} ${y + r * 1.3}L${x - r * 1.3} ${y}Z"/>`;
      if (n.tipo === 'lugar') return `<rect class="${c}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>`;
      if (n.tipo === 'objeto' || n.tipo === 'carta') return `<path class="${c}" d="M${x} ${y - r * 1.2}L${x + r * 1.2} ${y + r}L${x - r * 1.2} ${y + r}Z"/>`;
      if (n.tipo === 'historia') return `<path class="${c}" d="M${x - r * .8} ${y - r}H${x + r * .8}L${x + r * 1.4} ${y}L${x + r * .8} ${y + r}H${x - r * .8}L${x - r * 1.4} ${y}Z"/>`;
      return `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
    };
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; lienzo.appendChild(tip);

    function dibujar() {
      const id = foco.value, tipo = tipoSel.value;
      const aristas = A.filter(a => (!tipo || a.tipo === tipo) && (!id || a.a === id || a.b === id));
      let pos = {}, W = 1000, H = 760, visibles;
      if (id) {
        // Vista de una ficha: ella en el centro y sus conexiones alrededor, con nombre.
        const vecinos = [...new Set(aristas.map(a => a.a === id ? a.b : a.a))];
        const ancho = lienzo.clientWidth || 800;
        W = Math.max(360, Math.min(1000, ancho)); H = W < 600 ? W * 1.05 : W * 0.62;
        const R = Math.min(W, H) * (W < 600 ? .36 : .38);
        pos[id] = [W / 2, H / 2];
        vecinos.forEach((v, k) => { const ang = -Math.PI / 2 + 2 * Math.PI * k / Math.max(1, vecinos.length); pos[v] = [W / 2 + R * Math.cos(ang) * (W < 600 ? .92 : 1.25), H / 2 + R * Math.sin(ang)]; });
        visibles = [id, ...vecinos];
      } else {
        N.forEach(n => { pos[n.id] = [n.x, n.y]; });
        visibles = tipo ? [...new Set(aristas.flatMap(a => [a.a, a.b]))] : N.map(n => n.id);
      }
      const conEtiqueta = id ? new Set(visibles) : new Set(N.filter(n => n.grado >= 5).map(n => n.id));
      let svg = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${id ? `Conexiones de ${esc(por[id].nombre)}: ${aristas.length}` : `Mapa del universo: ${visibles.length} fichas y ${aristas.length} conexiones`}. La lista accesible está debajo.">`;
      aristas.forEach(a => { const p1 = pos[a.a], p2 = pos[a.b]; if (p1 && p2) svg += `<line class="a-${a.tipo}" x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}"/>`; });
      visibles.forEach(v => {
        const n = por[v], [x, y] = pos[v], r = id ? (v === id ? 14 : 9) : 4 + Math.min(6, n.grado);
        svg += `<g class="nodo" tabindex="0" role="link" data-id="${esc(v)}" aria-label="${esc(n.nombre)}, ${vec[v].length} conexiones">${forma(n, x, y, r)}${conEtiqueta.has(v) ? `<text class="etq" x="${x}" y="${y - r - 6}" text-anchor="middle">${esc(n.nombre)}</text>` : ''}</g>`;
      });
      lienzo.querySelector('svg') && lienzo.querySelector('svg').remove();
      lienzo.insertAdjacentHTML('afterbegin', svg + '</svg>');
      estado.textContent = id ? `${por[id].nombre}: ${aristas.length} ${aristas.length === 1 ? 'conexión' : 'conexiones'}. Tocá una ficha del borde para ir a ella.` : `${visibles.length} fichas y ${aristas.length} conexiones. Elegí una ficha para verla en detalle.`;
      // La lista acompaña el filtro
      document.querySelectorAll('.lista-conexiones > li').forEach(li => { li.hidden = !!id && li.dataset.nodo !== id; li.querySelectorAll('li[data-tipo]').forEach(x => { x.hidden = !!tipo && x.dataset.tipo !== tipo; }); });
      const s = new URLSearchParams(); if (id) s.set('ficha', id); if (tipo) s.set('tipo', tipo);
      history.replaceState(null, '', location.pathname + (s.toString() ? '?' + s : ''));
    }
    const mostrarTip = (g, ev) => {
      const n = por[g.dataset.id], caja = lienzo.getBoundingClientRect(), r = g.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(n.nombre)}</b><br>${vec[n.id].length} ${vec[n.id].length === 1 ? 'conexión' : 'conexiones'}`;
      tip.hidden = false;
      const x = (ev && ev.clientX ? ev.clientX : r.left + r.width / 2) - caja.left;
      tip.style.left = Math.min(Math.max(6, x + 12), caja.width - tip.offsetWidth - 6) + 'px';
      tip.style.top = Math.max(6, r.top - caja.top - tip.offsetHeight - 8) + 'px';
      const id = n.id;
      lienzo.querySelectorAll('line').forEach((l, k) => l.classList.remove('atenuado'));
      if (!foco.value) {
        const cerca = new Set([id, ...vec[id].map(a => a.a === id ? a.b : a.a)]);
        lienzo.querySelectorAll('.nodo').forEach(nd => nd.classList.toggle('atenuado', !cerca.has(nd.dataset.id)));
      }
    };
    const ocultarTip = () => { tip.hidden = true; lienzo.querySelectorAll('.atenuado').forEach(x => x.classList.remove('atenuado')); };
    const ir = g => {
      const id = g.dataset.id;
      if (foco.value === id || (foco.value && id !== foco.value)) { location.href = new URL(por[id].url, location.href).href; return; }
      foco.value = id; dibujar();
      const nuevo = lienzo.querySelector(`.nodo[data-id="${CSS.escape(id)}"]`); if (nuevo) nuevo.focus();
    };
    lienzo.addEventListener('pointerover', e => { const g = e.target.closest('.nodo'); if (g) mostrarTip(g, e); });
    lienzo.addEventListener('pointerout', e => { if (e.target.closest('.nodo')) ocultarTip(); });
    lienzo.addEventListener('focusin', e => { const g = e.target.closest('.nodo'); if (g) mostrarTip(g); });
    lienzo.addEventListener('focusout', ocultarTip);
    lienzo.addEventListener('click', e => { const g = e.target.closest('.nodo'); if (g) ir(g); });
    lienzo.addEventListener('keydown', e => { const g = e.target.closest('.nodo'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ir(g); } });
    foco.addEventListener('change', dibujar); tipoSel.addEventListener('change', dibujar);
    const p = new URLSearchParams(location.search);
    if (p.get('ficha') && por[p.get('ficha')]) foco.value = p.get('ficha');
    if (p.get('tipo')) tipoSel.value = p.get('tipo');
    window.matchMedia('(max-width:600px)').addEventListener('change', () => { if (foco.value) dibujar(); });
    dibujar();
  }
})();
