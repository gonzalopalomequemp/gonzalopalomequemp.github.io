/* Páginas de obra: menú móvil, visor accesible de fotogramas y botón para compartir. */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  // ===== Menú móvil (mismo comportamiento que la portada) =====
  const botonMenu = document.getElementById('boton-menu');
  const menu = document.getElementById('menu');
  const textoMenu = document.getElementById('boton-menu-txt');
  function abrirMenu(abrir) {
    if (!botonMenu || !menu) return;
    menu.classList.toggle('abierto', abrir);
    botonMenu.setAttribute('aria-expanded', abrir);
    textoMenu.textContent = abrir ? 'Cerrar' : 'Menú';
    document.body.classList.toggle('menu-abierto', abrir);
    [document.getElementById('contenido'), document.querySelector('.pie')].forEach(el => el && (el.inert = abrir));
  }
  if (botonMenu && menu) {
    botonMenu.addEventListener('click', () => abrirMenu(botonMenu.getAttribute('aria-expanded') !== 'true'));
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => abrirMenu(false)));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menu.classList.contains('abierto')) { abrirMenu(false); botonMenu.focus(); }
    });
    window.addEventListener('resize', () => { if (window.innerWidth > 1080 && menu.classList.contains('abierto')) abrirMenu(false); });
  }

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
})();
