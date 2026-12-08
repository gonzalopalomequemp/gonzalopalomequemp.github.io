/* Filmoteca de la portada (primera pantalla): un fotograma por corto, en el orden de datos/cortos.json.
   El bloque lo arma herramientas/generar_portada.py; sin JavaScript se ve el primero (Pulseada) con su ficha.
   - Anterior / siguiente, rayas de posición, flechas del teclado (← → Inicio Fin) y deslizamiento táctil horizontal.
   - Sin reproducción automática. Fundido suave entre fotogramas (ninguno con «reducir movimiento»).
   - Cada imagen se descarga recién cuando se muestra (y la siguiente, en un momento libre). */
(function () {
  var raiz = document.querySelector('.filmoteca');
  if (!raiz) return;
  var cuadros = [].slice.call(raiz.querySelectorAll('.fil-cuadro'));
  var puntos = [].slice.call(raiz.querySelectorAll('.fil-punto'));
  var estado = raiz.querySelector('#fil-estado');
  var total = cuadros.length;
  if (total < 2) return;
  var actual = 0, pedido = 0;
  var quieto = window.matchMedia('(prefers-reduced-motion: reduce)');

  function cargar(i) { // los cuadros ocultos tienen loading="lazy": se piden al mostrarse o al adelantarlos
    var im = cuadros[i].querySelector('img');
    if (im && im.loading === 'lazy') im.loading = 'eager';
    return im;
  }
  function listo(im) {
    if (!im) return Promise.resolve();
    if (im.complete && im.naturalWidth) return Promise.resolve();
    return new Promise(function (ok) {
      im.addEventListener('load', ok, { once: true });
      im.addEventListener('error', ok, { once: true });
      setTimeout(ok, 4000); // si la red tarda, se muestra igual (el marco negro conserva el tamaño)
    });
  }

  function ir(n, anunciar) {
    n = (n + total) % total;
    if (n === actual) return;
    var turno = ++pedido, previo = cuadros[actual], nuevo = cuadros[n];
    actual = n;
    puntos.forEach(function (p, i) { if (i === n) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current'); });
    if (anunciar && estado) estado.textContent = 'Fotograma ' + (n + 1) + ' de ' + total + ': ' + nuevo.dataset.obra + ' (' + nuevo.dataset.anio + ')';
    var im = cargar(n);
    nuevo.hidden = false;
    listo(im).then(function () {
      if (turno !== pedido) return; // otro cambio pidió paso mientras cargaba
      cuadros.forEach(function (c) { if (c !== nuevo && c !== previo) { c.classList.remove('activo', 'saliendo'); c.hidden = true; } });
      previo.classList.remove('activo'); previo.classList.add('saliendo'); previo.inert = true;
      nuevo.inert = false; nuevo.classList.remove('saliendo');
      void nuevo.offsetWidth; // para que el fundido arranque desde 0
      nuevo.classList.add('activo');
      var fin = function () { if (turno === pedido) { previo.hidden = true; previo.classList.remove('saliendo'); } };
      if (quieto.matches) fin(); else setTimeout(fin, 520);
      adelantar(n + 1);
    });
  }
  function adelantar(n) { // la siguiente imagen, cuando el navegador está libre
    var i = (n + total) % total, pedir = function () { cargar(i); };
    if ('requestIdleCallback' in window) requestIdleCallback(pedir, { timeout: 3000 }); else setTimeout(pedir, 1200);
  }

  cuadros.forEach(function (c, i) { if (i !== actual) c.inert = true; });
  raiz.querySelectorAll('.fil-flecha').forEach(function (b) {
    b.addEventListener('click', function () { ir(actual + Number(b.dataset.paso), true); });
  });
  puntos.forEach(function (p, i) { p.addEventListener('click', function () { ir(i, true); }); });

  // Teclado: con el foco dentro de la filmoteca, ← → cambian de fotograma; Inicio y Fin van al primero y al último
  raiz.addEventListener('keydown', function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var destino = { ArrowLeft: actual - 1, ArrowRight: actual + 1, Home: 0, End: total - 1 }[ev.key];
    if (destino === undefined) return;
    ev.preventDefault();
    ir(destino, true);
    if (ev.target.classList && ev.target.classList.contains('fil-punto')) puntos[actual].focus();
  });

  // Deslizamiento táctil: solo gestos claramente horizontales (el desplazamiento vertical de la página sigue libre)
  var marco = raiz.querySelector('.fil-marco'), x0 = null, y0 = 0;
  marco.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse') { x0 = ev.clientX; y0 = ev.clientY; } });
  marco.addEventListener('pointercancel', function () { x0 = null; });
  marco.addEventListener('pointerup', function (ev) {
    if (x0 === null) return;
    var dx = ev.clientX - x0, dy = ev.clientY - y0; x0 = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(actual + (dx < 0 ? 1 : -1), true);
  });

  // Con la primera imagen ya cargada, se adelanta la segunda
  listo(cuadros[0].querySelector('img')).then(function () { adelantar(1); });
})();
