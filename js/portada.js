/* =========================================================
   Portada (index.html): sección activa del menú, escena escrita a máquina,
   «Fuera de guion» por meses, últimas novedades, filtros de proyectos,
   showreel y copiar mail.
   Necesita (en este orden): datos/portada.js, descubrimientos.js,
   fuera-de-guion/rutas.js y js/comun.js.
   ========================================================= */
(function () {
  'use strict';
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ===== Navegación: sección activa =====
    // Las anclas de la portada están dentro de los grupos del menú (Obra → #obra, #desarrollo; Contacto → #servicios, #contacto…).
    // Se marca el enlace (aria-current) y su grupo (clase «activo»: línea roja bajo la entrada principal).
    const menu = document.getElementById('menu');
    const enlaces = menu ? [...menu.querySelectorAll('a[href^="#"]')] : [];
    const secciones = enlaces.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    if ('IntersectionObserver' in window) {
      const vistas = new Map();
      const marcar = () => {
        let activa = null;
        secciones.forEach(s => { if (vistas.get(s)) activa = activa || s; });
        menu.querySelectorAll('.nav-item.activo').forEach(li => li.classList.remove('activo'));
        enlaces.forEach(a => {
          const es = activa && a.getAttribute('href') === '#' + activa.id;
          if (es) { a.setAttribute('aria-current', 'true'); a.closest('.nav-item').classList.add('activo'); }
          else a.removeAttribute('aria-current');
        });
      };
      const obs = new IntersectionObserver(es => { es.forEach(e => vistas.set(e.target, e.isIntersecting)); marcar(); }, { rootMargin: '-45% 0px -50% 0px' });
      secciones.forEach(s => obs.observe(s));

      // Corte entre secciones: la línea del encabezado de escena se traza una vez al entrar
      const escenas = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('en-escena'); escenas.unobserve(e.target); } }), { rootMargin: '0px 0px -15% 0px' });
      document.querySelectorAll('.seccion').forEach(s => escenas.observe(s));
    } else {
      document.querySelectorAll('.seccion').forEach(s => s.classList.add('en-escena'));
    }

    // ===== Entrada de las piezas de cada sección (solo si no se pidió reducir el movimiento) =====
    // Sin JavaScript, sin IntersectionObserver o con «reducir movimiento», todo se ve desde el principio.
    if ('IntersectionObserver' in window && !reducir) {
      const piezas = [...document.querySelectorAll('.seccion :is(.destacada, .cartel, .filmo-destacada, .filmo-grilla .sv-obra, .proy-grilla .proy-tarjeta, .srv, .paso, .faq-item, .retrato-ed)')];
      const entrar = new IntersectionObserver(es => es.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('visto'); entrar.unobserve(e.target);
      }), { rootMargin: '0px 0px -8% 0px' });
      piezas.forEach(el => {
        // Las que ya están en pantalla al cargar no se animan
        if (el.getBoundingClientRect().top < window.innerHeight) return;
        const hermanos = [...el.parentElement.children];
        el.style.setProperty('--retraso', `${Math.min(hermanos.indexOf(el), 3) * 70}ms`);
        el.classList.add('revela'); entrar.observe(el);
      });
      // Si una pieza recibe el foco con el teclado antes de entrar en pantalla, se muestra de inmediato
      document.addEventListener('focusin', e => { const r = e.target.closest && e.target.closest('.revela:not(.visto)'); if (r) r.classList.add('visto'); });
    }

    // ===== Escena de la portada: escritura breve y accesible =====
    // El texto completo está siempre disponible para lectores de pantalla (span .sr); lo animado está oculto para ellos.
    const maquina = document.getElementById('maquina');
    if (!reducir && maquina) {
      const texto = maquina.textContent; maquina.textContent = '';
      const cursor = document.createElement('span'); cursor.className = 'cursor'; cursor.setAttribute('aria-hidden', 'true');
      maquina.after(cursor);
      const resto = [...document.querySelectorAll('.pagina .personaje, .pagina .acotacion, .pagina .dialogo, .pagina .transicion')];
      resto.forEach(el => el.classList.add('espera'));
      let i = 0;
      const paso = Math.max(10, Math.round(1500 / texto.length));   // dura cerca de 1,5 segundos
      const escribir = () => {
        if (i <= texto.length) { maquina.textContent = texto.slice(0, i); i += 1; setTimeout(escribir, paso); }
        else { cursor.remove(); resto.forEach((el, n) => setTimeout(() => el.classList.add('visto'), 180 * (n + 1))); }
      };
      const hoja = maquina.closest('.pagina');
      if ('IntersectionObserver' in window && hoja) {
        const ver = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { ver.disconnect(); setTimeout(escribir, 250); } }, { rootMargin: '0px 0px -20% 0px' });
        ver.observe(hoja);
      } else setTimeout(escribir, 450);
    }

    // ===== Fuera de guion en la portada: meses, filtros y reseñas (datos en descubrimientos.js) =====
    const descubrimientos = window.DESCUBRIMIENTOS || [];
    const emojis = { 5: ['🎖️','Obra maestra'], 4: ['👍','Está buena'], 3: ['😅','Meh'], 2: ['👎','Mala'], 1: ['💀','Pésima'] };
    const lista = document.getElementById('lista-descubrimientos');
    const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    // Dirección de la página de cada reseña (fuera-de-guion/rutas.js, generado por herramientas/generar_fuera_de_guion.py)
    const SLUG_TIPO = { 'Cine': 'cine', 'Series': 'series', 'Música': 'musica', 'Juegos': 'juegos', 'Cómics': 'comics', 'Libros': 'libros' };
    const rutaResena = i => { const s = (window.FDG_RUTAS || {})[`${SLUG_TIPO[i.tipo]}-${i.n}`]; return s ? `fuera-de-guion/resenas/${s}/` : ''; };
    const coincide = (i, f) => f === 'todo' || i.tipo === f || (f === 'Lectura' && (i.tipo === 'Cómics' || i.tipo === 'Libros'));
    let mesActual = 0, filtroActual = 'todo';
    const barraMeses = document.getElementById('meses');
    barraMeses.innerHTML = descubrimientos.map((m, k) => `<button role="tab" data-mes="${k}" aria-selected="${k === 0}">${esc(m.mes.replace(/ \d{4}$/, ''))}<span class="sr"> ${esc(m.mes.slice(-4))}</span></button>`).join('');
    barraMeses.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      mesActual = +b.dataset.mes;
      barraMeses.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
      pintar(filtroActual);
    }));
    function pintar(filtro) {
      filtroActual = filtro;
      const m = descubrimientos[mesActual];
      if (!m) { lista.innerHTML = ''; return; }
      const its = m.items.filter(i => coincide(i, filtro));
      lista.innerHTML = its.length ? `<h3 class="mes">${esc(m.mes)}</h3><ul class="items">` + its.map(i => {
        const e = emojis[i.nota];
        const nota = e ? `<span class="nota" role="img" aria-label="${e[1]}" title="${e[1]}">${e[0]}</span>` : `<span class="nota sin">Sin valorar</span>`;
        const meta = [i.autor, i.anio].filter(Boolean).map(esc).join(', ');
        const resena = (i.texto && i.texto.length)
          ? `<details><summary>Leer reseña</summary>${i.texto.map(p => `<p>${esc(p)}</p>`).join('')}${rutaResena(i) ? `<p class="abrir-resena"><a href="${rutaResena(i)}">Abrir la reseña en su página<span class="sr">: ${esc(i.titulo)}</span> →</a></p>` : ''}</details>` : '';
        return `<li class="item">${nota}<div><p class="tipo">${esc(i.tipo)}${i.n ? ` <span class="num-item">#${i.n}</span>` : ''}</p><h3>${esc(i.titulo)}</h3>${meta ? `<p class="meta">${meta}</p>` : ''}${resena}</div></li>`;
      }).join('') + '</ul>' : `<p class="vacio">En ${esc(m.mes.toLowerCase())} no hay nada de este tipo.</p>`;
    }
    document.querySelectorAll('.filtros button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('.filtros button').forEach(x => x.setAttribute('aria-pressed', x === b));
      pintar(b.dataset.filtro);
    }));
    pintar('todo');

    // ===== Últimas novedades (solo datos reales) =====
    // Las novedades fijas están en datos/portada.js; las de «Fuera de guion» se suman solas.
    const NOVEDADES = (window.PORTADA && window.PORTADA.novedades) || [];
    (function () {
      const ul = document.getElementById('nov-lista'), sec = document.getElementById('novedades');
      if (!ul || !sec) return;
      const items = NOVEDADES.map(n => ({ k: n.etiqueta, f: n.fecha, t: n.titulo, m: n.texto, href: n.href }));
      const ultimo = descubrimientos[0];
      if (ultimo) {
        ultimo.items.slice(-2).reverse().forEach(i => items.push({ k: i.tipo, f: ultimo.mes, t: i.titulo, m: [i.autor, i.anio].filter(Boolean).join(', '), nota: i.nota, mes: 0 }));
      }
      for (let k = 0; k < descubrimientos.length && items.length < 4; k++) {
        const r = [...descubrimientos[k].items].reverse().find(i => i.texto && i.texto.length);
        if (r) { const ruta = rutaResena(r); items.push({ k: 'Última reseña', f: descubrimientos[k].mes, t: r.titulo, m: [r.autor, r.anio].filter(Boolean).join(', '), nota: r.nota, mes: ruta ? null : k, href: ruta || null }); break; }
      }
      if (!items.length) return;
      ul.innerHTML = items.slice(0, 4).map(n => {
        const e = emojis[n.nota];
        const href = n.href || '#descubriendo';
        return `<li><a href="${esc(href)}"${n.mes != null ? ` data-mes="${n.mes}"` : ''}><span class="nov-k"><b>${esc(n.k)}</b>${esc(n.f || '')}</span><h3>${esc(n.t)}</h3>${n.m ? `<span class="nov-m">${esc(n.m)}</span>` : ''}${e ? `<span class="nov-n" role="img" aria-label="Valoración: ${e[1]}">${e[0]}</span>` : ''}</a></li>`;
      }).join('');
      sec.hidden = false;
      ul.addEventListener('click', e => {
        const a = e.target.closest('a[data-mes]'); if (!a) return;
        const b = barraMeses.querySelector(`[data-mes="${a.dataset.mes}"]`); if (b) b.click();
      });
    })();

    // ===== En desarrollo: filtros por formato (el catálogo y los botones los genera herramientas/generar_proyectos.py) =====
    (function () {
      const caja = document.getElementById('proy-filtros');
      const items = document.querySelectorAll('#proy-grilla > li');
      if (!caja || !items.length) return;
      const botones = caja.querySelectorAll('button[data-filtro]');
      const cuenta = document.getElementById('proy-cuenta'), vacio = document.getElementById('filtro-vacio');
      const restablecer = document.getElementById('proy-restablecer');
      const total = items.length;
      caja.hidden = false;
      function aplicar(f) {
        botones.forEach(x => x.setAttribute('aria-pressed', x.dataset.filtro === f));
        let n = 0;
        items.forEach(li => { const ver = f === 'todos' || li.dataset.formato === f; li.hidden = !ver; if (ver) n += 1; });
        vacio.hidden = n > 0;
        restablecer.hidden = f === 'todos';
        const b = caja.querySelector(`button[data-filtro="${f}"]`);
        const nombre = b ? b.firstChild.textContent.trim().toLowerCase() : '';
        cuenta.textContent = f === 'todos' ? `${total} de ${total} proyectos`
          : `${n} de ${total} ${total === 1 ? 'proyecto' : 'proyectos'} · ${nombre}`;
      }
      caja.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-filtro]');
        if (b) aplicar(b.dataset.filtro);
      });
      restablecer.addEventListener('click', () => {
        aplicar('todos');
        caja.querySelector('button[data-filtro="todos"]').focus();
      });
    })();

    // ===== Showreel: solo si hay video cargado =====
    (function () {
      const SHOWREEL = (window.PORTADA && window.PORTADA.showreel) || '';
      if (!SHOWREEL) return;
      const btn = document.getElementById('ver-showreel'), dlg = document.getElementById('showreel'), marco = document.getElementById('marco-video');
      if (!btn || !dlg || typeof dlg.showModal !== 'function') return;
      const yt = SHOWREEL.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
      btn.hidden = false;
      btn.addEventListener('click', () => {
        marco.innerHTML = yt
          ? `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0" title="Showreel de Gonzalo Palomeque" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`
          : `<video src="${esc(SHOWREEL)}" controls autoplay playsinline></video>`;
        dlg.showModal();
      });
      const cerrar = () => { dlg.close(); };
      document.getElementById('cerrar-showreel').addEventListener('click', cerrar);
      dlg.addEventListener('close', () => { marco.innerHTML = ''; btn.focus(); });
      dlg.addEventListener('click', e => { if (e.target === dlg) cerrar(); });
    })();

    // ===== Escena oculta («post-créditos»): solo si datos/portada.js tiene texto =====
    (function () {
      const texto = ((window.PORTADA || {}).escenaOculta || '').trim();
      const marca = document.querySelector('.pie b');
      if (!texto || !marca || !window.HTMLDialogElement) return;
      const boton = document.createElement('button');
      boton.type = 'button'; boton.className = 'post-creditos'; boton.setAttribute('aria-haspopup', 'dialog');
      boton.innerHTML = 'Fundido a negro.<span class="sr"> Hay una escena después de los créditos: abrila</span>';
      marca.replaceWith(boton);
      const dlg = document.createElement('dialog');
      dlg.className = 'escena-oculta'; dlg.setAttribute('aria-labelledby', 'escena-oculta-t');
      dlg.innerHTML = '<h2 class="sr" id="escena-oculta-t">Escena después de los créditos</h2><div class="pagina"></div><p class="escena-oculta-acc"><button type="button" class="boton chico">Cerrar</button></p>';
      const hoja = dlg.querySelector('.pagina');
      // Guion simple: encabezado, personaje + diálogo, acotación, transición y acción
      let previo = '';
      texto.split('\n').forEach((crudo, i, todas) => {
        const l = crudo.trim();
        if (!l) { previo = ''; return; }
        const p = document.createElement('p');
        const siguiente = (todas[i + 1] || '').trim();
        if (/^(INT|EXT|INT\.\/EXT)\.?\s/i.test(l)) p.className = 'escena';
        else if (/^[^a-záéíóúñü]+:$/.test(l)) p.className = 'transicion';
        else if (/^\(.*\)$/.test(l)) p.className = 'acotacion';
        else if (previo === 'personaje' || previo === 'acotacion' || previo === 'dialogo') p.className = 'dialogo';
        else if (l === l.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(l) && l.length <= 40 && siguiente) p.className = 'personaje';
        else p.className = 'accion';
        p.textContent = l; previo = p.className; hoja.append(p);
      });
      document.body.append(dlg);
      boton.addEventListener('click', () => dlg.showModal());
      dlg.querySelector('.escena-oculta-acc button').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => boton.focus());
    })();

    // Copiar mail
    document.getElementById('copiar').addEventListener('click', async () => {
      const aviso = document.getElementById('copiado');
      try { await navigator.clipboard.writeText(document.getElementById('mail').textContent.trim()); aviso.textContent = 'Mail copiado'; }
      catch { aviso.textContent = 'Seleccioná el mail y copialo a mano'; }
    });
})();
