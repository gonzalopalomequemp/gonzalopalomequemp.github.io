/* =========================================================
   Laboratorio creativo: piezas comunes a las tres herramientas.
   - Guardado local (localStorage) con aviso si el navegador no lo permite.
   - Exportar a TXT o JSON e importar JSON.
   No usa servidores ni servicios externos: todo queda en el dispositivo.
   ========================================================= */
window.Lab = (() => {
  'use strict';
  const PREFIJO = 'lab:';
  let disponible = true;
  try { const k = PREFIJO + 'prueba'; localStorage.setItem(k, '1'); localStorage.removeItem(k); } catch (e) { disponible = false; }

  // Mensaje fijo sobre el almacenamiento, en todas las páginas del laboratorio
  document.querySelectorAll('#lab-almacen').forEach(p => {
    p.textContent = disponible
      ? ''
      : 'Atención: este navegador no permite guardar (puede ser una ventana privada). Lo que hagas se pierde al cerrar la pestaña; exportalo antes.';
  });

  function leer(clave, inicial) {
    if (!disponible) return inicial;
    try { const v = localStorage.getItem(PREFIJO + clave); return v ? JSON.parse(v) : inicial; } catch (e) { return inicial; }
  }
  let pidioPersistencia = false;
  function guardar(clave, valor) {
    if (!disponible) return false;
    try {
      localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
      // Pide al navegador que no borre estos datos por falta de espacio (si lo permite; no muestra nada)
      if (!pidioPersistencia && navigator.storage && navigator.storage.persist) { pidioPersistencia = true; navigator.storage.persist().catch(() => {}); }
      return true;
    } catch (e) { return false; }
  }

  const hora = () => new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' });
  const fecha = (iso) => new Date(iso).toLocaleDateString('es-UY', { day: 'numeric', month: 'short', year: 'numeric' });
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const azar = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const slug = (t) => String(t || 'borrador').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'borrador';

  function descargar(nombre, contenido, tipo) {
    const blob = new Blob([contenido], { type: tipo + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /** Conecta los botones de exportar/importar de la página.
   *  opciones: { herramienta, nombre():string, txt():string, json():object, importar(datos):string } */
  function exportacion(op) {
    const caja = document.querySelector('.lab-export');
    if (!caja) return;
    const estado = caja.querySelector('[data-estado-export]');
    const avisar = (t) => { estado.textContent = t; clearTimeout(avisar.h); avisar.h = setTimeout(() => { estado.textContent = ''; }, 5000); };
    caja.addEventListener('click', ev => {
      const b = ev.target.closest('[data-exportar]'); if (!b) return;
      const base = `${op.herramienta}-${slug(op.nombre())}-${new Date().toISOString().slice(0, 10)}`;
      if (b.dataset.exportar === 'txt') descargar(base + '.txt', op.txt(), 'text/plain');
      else descargar(base + '.json', JSON.stringify({ herramienta: op.herramienta, version: 1, exportado: new Date().toISOString(), datos: op.json() }, null, 2), 'application/json');
      avisar('Archivo descargado.');
    });
    const entrada = caja.querySelector('[data-importar]');
    entrada.addEventListener('change', async () => {
      const f = entrada.files[0]; entrada.value = '';
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j || j.herramienta !== op.herramienta || !j.datos) throw new Error(`Ese archivo no es una exportación de esta herramienta (${op.herramienta}).`);
        avisar(op.importar(j.datos));
      } catch (e) { avisar(e instanceof SyntaxError ? 'No se pudo leer: el archivo no es un JSON válido.' : e.message); }
    });
    caja.querySelector('[data-elegir-archivo]').addEventListener('click', () => entrada.click());
  }

  /** Guardado con demora mientras se escribe, con aviso «Guardado en este dispositivo». */
  function autoguardado(fn, estadoEl, ms = 500) {
    let t;
    return () => {
      clearTimeout(t);
      if (estadoEl) estadoEl.textContent = 'Guardando…';
      t = setTimeout(() => { const ok = fn(); if (estadoEl) estadoEl.textContent = ok ? `Guardado en este dispositivo · ${hora()}` : 'Sin guardar (el navegador no lo permite): exportá antes de salir.'; }, ms);
    };
  }

  return { disponible, leer, guardar, descargar, exportacion, autoguardado, hora, fecha, id, azar, slug };
})();
