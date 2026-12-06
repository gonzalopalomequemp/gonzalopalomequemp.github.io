/* =========================================================
   Comportamiento común a todas las páginas del sitio:
   navegación principal (menús desplegables y panel móvil), visor accesible de imágenes, botón «Compartir enlace»
   y marcador de reemplazo cuando una portada no carga.
   No depende de ninguna biblioteca.
   ========================================================= */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  // ===== Navegación principal =====
  // Escritorio (≥1024 px): los grupos (Obra, Xunniverse, Escritura, Contacto) abren un menú con clic, Enter o Espacio;
  // flechas para moverse, Escape para cerrar (el foco vuelve al botón), clic afuera o Tab fuera del grupo también cierran.
  // Menos de 1024 px: «Menú» abre un panel a pantalla completa con todos los grupos desplegados.
  const botonMenu = document.getElementById('boton-menu');
  const menu = document.getElementById('menu');
  const textoMenu = document.getElementById('boton-menu-txt');
  const grupos = menu ? [...menu.querySelectorAll('.nav-boton')] : [];
  const escritorio = window.matchMedia('(min-width:1024px)');
  const subDe = b => document.getElementById(b.getAttribute('aria-controls'));
  const enlacesDe = b => [...subDe(b).querySelectorAll('a')];
  function grupo(b, abrir) { b.setAttribute('aria-expanded', abrir ? 'true' : 'false'); }
  function cerrarGrupos(excepto) { grupos.forEach(b => { if (b !== excepto) grupo(b, false); }); }
  grupos.forEach(b => {
    b.addEventListener('click', () => {
      const abrir = b.getAttribute('aria-expanded') !== 'true';
      if (escritorio.matches) cerrarGrupos(b);
      grupo(b, abrir);
    });
    b.addEventListener('keydown', e => {
      if (!escritorio.matches) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); cerrarGrupos(b); grupo(b, true);
        const l = enlacesDe(b); (e.key === 'ArrowDown' ? l[0] : l[l.length - 1]).focus();
      }
    });
    subDe(b).addEventListener('keydown', e => {
      if (!escritorio.matches) return;
      const l = enlacesDe(b), i = l.indexOf(document.activeElement);
      const ir = n => { e.preventDefault(); l[(n + l.length) % l.length].focus(); };
      if (e.key === 'ArrowDown') ir(i + 1);
      else if (e.key === 'ArrowUp') ir(i - 1);
      else if (e.key === 'Home') ir(0);
      else if (e.key === 'End') ir(l.length - 1);
    });
    // Tab fuera del grupo: se cierra (solo escritorio)
    b.parentElement.addEventListener('focusout', e => {
      if (escritorio.matches && !b.parentElement.contains(e.relatedTarget)) grupo(b, false);
    });
  });
  document.addEventListener('click', e => { if (escritorio.matches && menu && !menu.contains(e.target)) cerrarGrupos(); });

  function abrirMenu(abrir) {
    menu.classList.toggle('abierto', abrir);
    botonMenu.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    textoMenu.textContent = abrir ? 'Cerrar' : 'Menú';
    document.body.classList.toggle('menu-abierto', abrir);
    // Mientras el panel está abierto, el resto de la página no recibe foco.
    [document.getElementById('contenido'), document.querySelector('.pie')].forEach(el => el && (el.inert = abrir));
    if (abrir) { grupos.forEach(b => grupo(b, true)); const a = menu.querySelector('a, button'); if (a) a.focus(); }
  }
  if (botonMenu && menu) {
    botonMenu.addEventListener('click', () => abrirMenu(botonMenu.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      if (menu.classList.contains('abierto')) abrirMenu(false);
      else cerrarGrupos();
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const abierto = grupos.find(b => b.getAttribute('aria-expanded') === 'true');
      if (escritorio.matches && abierto) { grupo(abierto, false); abierto.focus(); }
      else if (menu.classList.contains('abierto')) { abrirMenu(false); botonMenu.focus(); }
    });
    escritorio.addEventListener('change', e => {
      if (e.matches && menu.classList.contains('abierto')) abrirMenu(false);
      cerrarGrupos();
    });
  }

  // ===== Portadas: si una imagen no carga, queda el marcador tipográfico =====
  const sinImagen = img => { if (img.closest('.tapa')) img.remove(); };
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG') sinImagen(e.target); }, true);
  document.querySelectorAll('.tapa img').forEach(img => { if (img.complete && !img.naturalWidth) sinImagen(img); });

  // ===== Visor de fotogramas =====
  const visor = document.getElementById('visor');
  const botones = Array.from(document.querySelectorAll('.galeria button[data-grande]'));
  if (visor && botones.length && typeof visor.showModal === 'function') {
    const img = document.getElementById('visor-img');
    const pie = document.getElementById('visor-pie');
    const cont = document.getElementById('visor-cont');
    const ant = document.getElementById('visor-ant');
    const sig = document.getElementById('visor-sig');
    let actual = 0, disparador = null;
    const unico = botones.length < 2;
    ant.hidden = sig.hidden = unico;

    function mostrar(i) {
      actual = (i + botones.length) % botones.length;
      const b = botones[actual];
      img.src = b.dataset.grande;
      img.alt = b.dataset.alt || '';
      pie.textContent = b.dataset.alt || '';
      cont.textContent = 'Imagen ' + (actual + 1) + ' de ' + botones.length;
    }
    botones.forEach((b, i) => b.addEventListener('click', () => {
      disparador = b;
      mostrar(i);
      visor.showModal();
      document.body.style.overflow = 'hidden';
    }));
    ant.addEventListener('click', () => mostrar(actual - 1));
    sig.addEventListener('click', () => mostrar(actual + 1));
    document.getElementById('visor-cerrar').addEventListener('click', () => visor.close());
    visor.addEventListener('keydown', e => {
      if (unico) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(actual - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(actual + 1); }
    });
    // Clic fuera de la imagen (en el fondo) cierra.
    visor.addEventListener('click', e => { if (e.target === visor) visor.close(); });
    // Escape lo maneja el propio <dialog>; al cerrarse, el foco vuelve a la miniatura.
    visor.addEventListener('close', () => {
      document.body.style.overflow = '';
      img.removeAttribute('src');
      if (disparador) disparador.focus();
    });
  } else if (botones.length) {
    // Sin <dialog>: cada miniatura abre la imagen directamente.
    botones.forEach(b => b.addEventListener('click', () => { window.location.href = b.dataset.grande; }));
  }

  // ===== Compartir =====
  const compartir = document.getElementById('compartir');
  const estado = document.getElementById('estado-compartir');
  if (compartir) {
    const url = compartir.dataset.url || window.location.href;
    const titulo = compartir.dataset.titulo || document.title;
    const avisar = t => { estado.textContent = t; setTimeout(() => { estado.textContent = ''; }, 4000); };
    compartir.addEventListener('click', async () => {
      if (navigator.share) {
        try { await navigator.share({ title: titulo, url }); return; }
        catch (err) { if (err && err.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(url);
        avisar('Enlace copiado.');
      } catch (err) {
        // Último recurso: seleccionar el enlace para copiarlo a mano.
        const campo = document.getElementById('enlace-obra');
        if (campo) { campo.hidden = false; campo.select(); }
        avisar('Copiá el enlace del campo.');
      }
    });
  }
  // ===== Progreso de lectura: una línea fina bajo la barra, solo en páginas largas =====
  // (las notas del Cuaderno tienen la suya, ligada al texto del artículo)
  if (!document.getElementById('cdg-progreso') && document.querySelector('.barra')) {
    const linea = document.createElement('div'); linea.className = 'progreso-lectura'; linea.setAttribute('aria-hidden', 'true');
    const barraP = document.createElement('span'); linea.append(barraP); document.body.append(linea);
    let pedido = false;
    const medir = () => {
      pedido = false;
      const total = document.documentElement.scrollHeight - window.innerHeight;
      linea.hidden = total < window.innerHeight * 1.5;
      barraP.style.transform = `scaleX(${total > 0 ? Math.min(1, window.scrollY / total) : 0})`;
    };
    const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(medir); } };
    addEventListener('scroll', pedir, { passive: true }); addEventListener('resize', pedir); addEventListener('load', pedir); medir();
  }
})();
