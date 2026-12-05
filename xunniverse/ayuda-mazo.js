'use strict';
/* =========================================================
   Xunniverse · ayuda en el constructor de mazos.
   Explica qué conviene poner y revisa el mazo en vivo. Solo lee
   el mazo que se está armando (B.ids) y los datos de las cartas;
   no cambia cómo se guarda ni qué se permite guardar.
   ========================================================= */
(() => {
  const q = s => document.querySelector(s);
  const COLORES = ['Rojo', 'Verde', 'Azul', 'Amarillo', 'Negro', 'Blanco'];
  const esMineral = k => k.t === 'U' || (k.t === 'P' && k.cl === 'Con efecto');

  // ---------- panel explicativo
  const deck = q('#builder .b-deck');
  const ayuda = XGuia.el(`<details class="xv-mazo-ayuda"${XGuia.LSg.get('xv_guia_mazo', false) ? '' : ' open'}>
    <summary>¿Cómo armar un buen mazo?</summary>
    <div>
      <p>Tocá una carta para sumarla o sacarla. Tocá <b>i</b> para verla grande con todos sus datos.</p>
      <ul>
        <li><b>35 cartas</b>: es lo que pide el reglamento.</li>
        <li><b>Personajes sin efecto</b>: pelean bien, pero no pueden ser Mineral.</li>
        <li><b>Personajes con efecto y Ubicaciones</b>: son tus Minerales posibles. Sin suficientes, no vas a poder pagar.</li>
        <li><b>Objetos</b>: se Equipan, uno por turno.</li>
        <li><b>Resonancia</b>: conviene que los colores de tus Minerales coincidan con las afinidades de tus Personajes.</li>
      </ul>
      <p>Los números entre paréntesis son la proporción recomendada. Es una guía: el mazo se guarda igual.</p>
      <p><a href="reglas.html#mazos" target="_blank" rel="noopener">Más en las reglas</a></p>
    </div></details>`);
  ayuda.addEventListener('toggle', () => XGuia.LSg.set('xv_guia_mazo', !ayuda.open));
  const lista = XGuia.el('<ul class="xv-check" aria-live="polite" aria-label="Revisión del mazo"></ul>');
  q('#dMix').after(ayuda, lista);

  // ---------- revisión en vivo
  function revisar() {
    if (typeof B === 'undefined' || typeof BY === 'undefined') return;
    const cs = [...B.ids].map(i => BY[i]).filter(Boolean);
    const n = cs.length, items = [];
    items.push(n === 35 ? ['ok', 'Tiene 35 cartas.'] : ['ojo', n < 35 ? `Faltan ${35 - n} cartas para llegar a 35.` : `Sobran ${n - 35} cartas.`]);
    const fuera = Object.keys(CAT_N).filter(k => { const c = cs.filter(x => cat(x) === k).length; return c < CAT_R[k][0] || c > CAT_R[k][1] });
    items.push(fuera.length ? ['ojo', `Fuera de la proporción recomendada: ${fuera.map(k => CAT_N[k]).join(', ')}.`] : ['ok', 'Respeta la proporción recomendada.']);
    const mins = cs.filter(esMineral).length;
    const minRec = CAT_R.Pcon[0] + CAT_R.U[0];   // mínimo de la proporción recomendada
    items.push([mins >= minRec ? 'ok' : 'ojo', `Minerales posibles: ${mins} (Personajes con efecto y Ubicaciones; se recomiendan ${minRec} o más).`]);
    if (n) {
      const sinMin = COLORES.filter(c => cs.some(k => k.t === 'P' && k.af.includes(c)) && !cs.some(k => esMineral(k) && k.mt.includes(c)));
      if (sinMin.length) items.push(['ojo', `Tenés Personajes ${sinMin.join(', ')} sin ningún Mineral de ese color: así no van a resonar.`]);
      else if (cs.some(k => k.t === 'P' && k.af.length)) items.push(['ok', 'Cada afinidad de tus Personajes tiene al menos un Mineral de su color.']);
    }
    lista.innerHTML = items.map(([c, t]) => `<li class="${c}">${t}</li>`).join('');
  }
  new MutationObserver(revisar).observe(q('#dList'), { childList: true });
  // (el constructor redibuja #dList cada vez que cambia el mazo)

  // ---------- botón «i» y teclado en cada carta del catálogo
  const pool = q('#pool');
  const etiqueta = pc => `${BY[pc.dataset.id].n}: ${pc.classList.contains('in') ? 'está en el mazo; Enter para sacarla' : 'Enter para sumarla al mazo'}. Tecla I para verla grande.`;
  function marcar() {
    pool.querySelectorAll('.pc:not([data-xv])').forEach(pc => {
      const k = BY[pc.dataset.id]; pc.dataset.xv = '1';
      pc.tabIndex = 0; pc.setAttribute('role', 'button');
      pc.setAttribute('aria-label', `${k.n}: ${pc.classList.contains('in') ? 'en el mazo, tocá para sacarla' : 'tocá para sumarla al mazo'}`);
      // «i» es un atajo visual; con teclado se usa la tecla I (dentro de un botón no puede ir otro botón)
      pc.insertAdjacentHTML('beforeend', '<span class="xv-pc-info" aria-hidden="true" title="Ver grande">i</span>');
    });
  }
  new MutationObserver(marcar).observe(pool, { childList: true });
  // se atiende antes que el clic del constructor, así «i» no suma ni saca la carta
  pool.addEventListener('click', e => { const b = e.target.closest('.xv-pc-info'); if (!b) return; e.stopPropagation(); XGuia.verCarta(+b.closest('.pc').dataset.id) }, true);
  pool.addEventListener('keydown', e => {
    const pc = e.target.closest('.pc'); if (!pc) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pc.click(); setTimeout(() => pc.setAttribute('aria-label', etiqueta(pc)), 0) }
    if (e.key === 'i' || e.key === 'I') { e.preventDefault(); XGuia.verCarta(+pc.dataset.id) }
  });
  marcar(); revisar();
})();
