/* Interacción de la guía del sistema visual (solo demostración) */
(function () {
  // Filtros y segmentos: un solo botón activo por grupo
  document.querySelectorAll('.sv-filtros, .sv-segmentos').forEach(function (g) {
    g.addEventListener('click', function (ev) {
      var b = ev.target.closest('.sv-filtro'); if (!b) return;
      g.querySelectorAll('.sv-filtro').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    });
  });
  // Buscador: botón para borrar
  var bus = document.getElementById('d-buscar'), lim = document.querySelector('.sv-buscador-limpiar');
  if (bus && lim) {
    bus.addEventListener('input', function () { lim.hidden = !bus.value; });
    lim.addEventListener('click', function () { bus.value = ''; lim.hidden = true; bus.focus(); });
  }
  // Botón «ocupado»
  var oc = document.getElementById('demo-ocupado');
  if (oc) oc.addEventListener('click', function () {
    oc.setAttribute('aria-busy', 'true'); oc.textContent = 'Procesando…';
    setTimeout(function () { oc.removeAttribute('aria-busy'); oc.textContent = 'Probar «ocupado»'; }, 1800);
  });
  // Ventana emergente nativa
  var dlg = document.getElementById('dialogo'), abrir = document.getElementById('abrir-dialogo');
  if (dlg && abrir && dlg.showModal) {
    abrir.addEventListener('click', function () { dlg.showModal(); });
    dlg.addEventListener('click', function (ev) { if (ev.target.closest('[data-cerrar]') || ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { abrir.focus(); });
  }
})();
