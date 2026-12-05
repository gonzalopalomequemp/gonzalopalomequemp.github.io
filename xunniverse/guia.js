'use strict';
/* =========================================================
   Xunniverse · capa de ayuda para principiantes.
   Solo LEE el estado del juego (G, XR, cartas) para explicar qué pasa
   y qué se puede hacer. No cambia reglas, costes, efectos, IA,
   sincronización ni las partidas guardadas.
   Guarda únicamente preferencias de ayuda en el navegador:
   xv_guia_vista (ya vio la bienvenida) y xv_guia_coach (guía en partida sí/no).
   ========================================================= */
const XGuia = (() => {
  const LSg = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) } catch (e) { return d } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }
  };
  const TIPO = { P: 'Personaje', U: 'Ubicación', O: 'Objeto' };
  const FASES = [['inicio', 'Inicio'], ['main', 'Minerales e Invocación'], ['combat', 'Combate'], ['end', 'Final']];
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild };

  // ===================================================== Vista ampliada de una carta
  let dlgCarta = null;
  function verCarta(id) {
    const k = BY[id]; if (!k) return;
    if (!dlgCarta) {
      dlgCarta = el(`<dialog class="xv-carta" aria-labelledby="xvc-n"><div class="xvc-in"><img id="xvc-img" alt=""><div class="xvc-txt"><p class="xvc-tipo" id="xvc-tipo"></p><h2 id="xvc-n"></h2><dl id="xvc-datos"></dl><div id="xvc-fx"></div><p class="xvc-ds" id="xvc-ds"></p><p class="xvc-ayuda"><a href="reglas.html#glosario" target="_blank" rel="noopener">¿Qué significa cada término? Glosario</a></p></div></div><button class="main" type="button" id="xvc-cerrar">Cerrar</button></dialog>`);
      document.body.appendChild(dlgCarta);
      dlgCarta.querySelector('#xvc-cerrar').onclick = () => dlgCarta.close();
      dlgCarta.addEventListener('click', e => { if (e.target === dlgCarta) dlgCarta.close() });
    }
    dlgCarta.querySelector('#xvc-img').src = IMG(id);
    dlgCarta.querySelector('#xvc-img').alt = `Carta ${k.n}`;
    dlgCarta.querySelector('#xvc-n').textContent = k.n;
    dlgCarta.querySelector('#xvc-tipo').textContent = [TIPO[k.t], k.cl, k.r].filter(Boolean).join(' · ');
    const filas = [['Coste', k.c], ['Ataque', k.a], ['Defensa', k.d], ['Afinidad', k.af.join(', ')],
      ['Color de Mineral', k.mt.join(', ')], ['Si la bajás a Minerales', (k.t === 'U' || (k.t === 'P' && k.cl === 'Con efecto')) && k.m ? `aporta ${k.m}` : '']]
      .filter(f => f[1] !== null && f[1] !== undefined && f[1] !== '');
    dlgCarta.querySelector('#xvc-datos').innerHTML = filas.map(f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('');
    const fx = k.fx.split('\n').filter(x => x.trim()).map(x => {
      const m = x.replace(/^•\s*/, '').match(/^\(([^)]+)\)\s*(.*)$/);
      return m ? `<li><span class="xvc-zona">${esc(m[1])}</span> ${esc(m[2])}</li>` : `<li>${esc(x.replace(/^•\s*/, ''))}</li>`;
    }).join('');
    dlgCarta.querySelector('#xvc-fx').innerHTML = fx ? `<h3>Efecto</h3><ul>${fx}</ul>` : '<p class="hint">Esta carta no tiene efecto.</p>';
    dlgCarta.querySelector('#xvc-ds').textContent = k.ds || '';
    if (!dlgCarta.open) dlgCarta.showModal();
    dlgCarta.querySelector('#xvc-cerrar').focus();
  }

  // ===================================================== Indicadores de turno, fase y acciones
  let panel = null;
  const coach = () => LSg.get('xv_guia_coach', null);
  function acciones() {
    const P = G.P, O = G.O, mio = G.myTurn && !G.over;
    if (!mio) return null;
    const lim = XR.mineralLimit(P);
    const paraMineral = P.hand.filter(c => !XR.canMineral(P, c, true));
    const invocables = P.hand.filter(c => CB(c.id).t !== 'O' && !XR.canInvoke(P, O, c, true));
    const equipables = P.hand.filter(c => CB(c.id).t === 'O' && !XR.canEquip(P, c, null, true) && P.field.some(F => !XR.canEquip(P, c, F, true)));
    let atacantes = [];
    try { atacantes = P.field.filter(F => { const o = XR.attackOptions(P, O, F); return !o.why && o.targets.length }) } catch (e) { atacantes = [] }
    let efectos = 0; try { efectos = XR.usable(P, O, true).filter(u => u.ok && u.auto).length } catch (e) { efectos = 0 }
    return { P, lim, paraMineral, invocables, equipables, atacantes, efectos, fase: P.turn.phase, primero: P.turn.n <= 2 };
  }
  function consejo(a) {
    if (G.over) return 'La partida terminó. Podés seguir mirando la mesa o salir para empezar otra.';
    if (!G.myTurn) return `Es el turno de ${esc(G.opName)}. Mirá en el registro lo que va haciendo; cuando termine, te toca a vos.`;
    const P = a.P;
    if (a.fase === 'main') {
      if (P.turn.mins < a.lim && a.paraMineral.length) return `<b>Paso 1 · Minerales.</b> Tocá una carta de tu mano con borde verde y elegí «Bajar a Minerales». Los Minerales pagan el Coste de lo que Invocás. Solo los Personajes con efecto y las Ubicaciones pueden ser Mineral (${P.turn.mins} de ${a.lim} este turno).`;
      if (a.invocables.length) return `<b>Paso 2 · Invocar.</b> Tocá una carta resaltada y elegí «Invocar» (o «Jugar Ubicación»). El juego elige qué Minerales Agotar para pagar el Coste. Podés Invocar ${a.invocables.length === 1 ? '1 carta' : a.invocables.length + ' cartas'} ahora.`;
      if (a.equipables.length) return `<b>Paso 3 · Equipar.</b> Podés Equipar un Objeto de tu mano a uno de tus Personajes: tocá el Objeto y elegí «Equipar».`;
      if (a.atacantes.length) return `<b>Paso 4 · Combate.</b> Tocá «Pasar a Combate» y después un Personaje tuyo para atacar. Ojo: después del Combate ya no podés Invocar.`;
      if (a.primero) return 'En tu primer turno de la partida nadie ataca. Cuando termines de bajar Minerales e Invocar, tocá «Terminar turno».';
      return 'No te quedan jugadas en esta fase. Tocá «Terminar turno» (o «Pasar a Combate» si querés atacar más adelante).';
    }
    if (a.fase === 'combat') {
      if (a.atacantes.length) return `<b>Combate.</b> Tocá un Personaje tuyo En pie y elegí «⚔ Atacar». Después elegí a quién: se compara su Ataque contra la Defensa del otro. Pueden atacar: ${a.atacantes.length}.`;
      return 'Ya no hay Personajes que puedan atacar. Tocá «Terminar turno».';
    }
    return 'Tu turno terminó.';
  }
  function chip(texto, estado, titulo) { return `<li class="xv-chip ${estado}" title="${esc(titulo || '')}">${texto}</li>` }
  function pintarEstado() {
    if (!panel || !G || !G.started) return;
    const a = acciones();
    const faseActual = G.myTurn && !G.over ? (a ? a.fase : 'main') : null;
    const pasos = FASES.map(([k, t], i) => `<li class="${k === faseActual ? 'actual' : ''}${faseActual && FASES.findIndex(f => f[0] === faseActual) > i ? ' hecha' : ''}"${k === faseActual ? ' aria-current="step"' : ''}>${t}</li>`).join('');
    let chips = '';
    if (a) {
      chips += chip(`Minerales ${a.P.turn.mins}/${a.lim}`, a.P.turn.mins < a.lim && a.paraMineral.length && a.fase === 'main' ? 'si' : 'no', 'Cartas que bajaste a Minerales este turno');
      chips += chip(`Invocar: ${a.fase === 'main' ? a.invocables.length : 0}`, a.fase === 'main' && a.invocables.length ? 'si' : 'no', 'Cartas de tu mano que podés Invocar o jugar ahora');
      chips += chip(`Equipar ${a.P.turn.eq}/1`, a.fase === 'main' && a.equipables.length ? 'si' : 'no', 'Un Objeto por turno');
      chips += chip(`Pueden atacar: ${a.atacantes.length}`, a.atacantes.length ? 'si' : 'no', a.primero ? 'En el primer turno de cada jugador no se ataca' : 'Personajes tuyos que pueden atacar');
      if (a.efectos) chips += chip(`Efectos para usar: ${a.efectos}`, 'si', 'Abrilos con el botón «Efectos»');
    }
    const quien = G.over ? 'Partida terminada' : G.myTurn ? 'Tu turno' : `Turno de ${esc(G.opName)}`;
    panel.innerHTML = `<div class="xv-quien ${G.myTurn && !G.over ? 'mio' : ''}"><b>${quien}</b>${G.P.turn.n ? `<span>Turno ${G.P.turn.n} de la partida</span>` : ''}</div>
      <ol class="xv-fases" aria-label="Fases del turno">${pasos}</ol>
      ${chips ? `<ul class="xv-chips" aria-label="Acciones disponibles">${chips}</ul>` : ''}
      ${coach() !== false ? `<p class="xv-consejo" role="status">${consejo(a || {})}</p>` : ''}
      <div class="xv-ayudas"><button type="button" class="mini" data-xv="coach">${coach() !== false ? 'Ocultar la guía' : 'Mostrar la guía'}</button><button type="button" class="mini" data-xv="glosario">Glosario</button><a class="mini" href="reglas.html" target="_blank" rel="noopener">Reglas completas</a></div>`;
  }
  function crearPanel() {
    if (panel) return;
    panel = el('<section class="xv-estado" id="xvEstado" aria-label="Estado del turno y ayuda"></section>');
    // En pantallas anchas va arriba de la barra lateral (no le quita alto a la mesa);
    // en celulares, debajo de la línea media, cerca de las cartas.
    const ancho = matchMedia('(min-width: 901px)');
    const ubicar = () => { if (ancho.matches) document.querySelector('#game .sidebar').prepend(panel); else document.querySelector('#game .midline').after(panel) };
    ubicar(); ancho.addEventListener('change', ubicar);
    panel.addEventListener('click', e => {
      const b = e.target.closest('[data-xv]'); if (!b) return;
      if (b.dataset.xv === 'coach') { LSg.set('xv_guia_coach', coach() === false); pintarEstado() }
      if (b.dataset.xv === 'glosario') glosario();
    });
  }

  // ===================================================== Glosario rápido (el completo está en reglas.html)
  const GLOSARIO = [
    ['Vida', 'Cada jugador empieza con 60. Si llega a 0, pierde.'],
    ['Campo de batalla', 'Donde están tus Personajes en juego. Máximo 5.'],
    ['Invocar', 'Poner un Personaje de tu mano en el Campo de batalla pagando su Coste.'],
    ['Coste', 'Cuánto Mineral hay que pagar para Invocar una carta o jugar una Ubicación.'],
    ['Mineral', 'Carta que bajaste a tu Zona de minerales para pagar Costes. Solo pueden ser Mineral los Personajes con efecto y las Ubicaciones. Podés bajar hasta 2 por turno.'],
    ['Agotar / Recargar', 'Al pagar, los Minerales usados se Agotan (quedan girados). Al empezar tu turno se Recargan.'],
    ['Afinidad', 'El color de una carta (Rojo, Verde, Azul, Amarillo, Negro o Blanco).'],
    ['Resonancia', 'Si pagás una carta con al menos un Mineral de su afinidad, resuena: se activa su línea marcada (Resonancia).'],
    ['En pie / Caído', 'Un Personaje En pie puede atacar y defender. Si pierde un combate queda Caído: no puede atacar, y si lo atacan se Destruye. Al empezar tu turno, tus Caídos se Reaniman.'],
    ['Destruir', 'La carta va a la Zona de descartes.'],
    ['Equipar', 'Unir un Objeto a uno de tus Personajes. Un Objeto por turno.'],
    ['Ubicación', 'Carta de lugar con efectos para tu lado de la mesa. Tenés una sola: si jugás otra, la anterior se Destruye.'],
    ['Mulligan', 'Una vez, antes de jugar tu primera carta, podés devolver tu mano, barajar y robar 4 nuevas.'],
    ['Una vez por turno / por partida', 'Efectos que usás vos desde el menú de la carta o el botón «Efectos». El juego controla que no los repitas.']
  ];
  function glosario() {
    const filas = GLOSARIO.map(([t, d]) => `<div class="xv-glos-item"><dt>${t}</dt><dd>${d}</dd></div>`).join('');
    modal(`<h3>Glosario rápido</h3><input class="xv-glos-buscar" type="search" placeholder="Buscar un término…" aria-label="Buscar un término"><dl class="xv-glos">${filas}</dl>
      <p class="hint">Todas las reglas, con ejemplos, en <a href="reglas.html" target="_blank" rel="noopener">Reglas completas</a>.</p><div class="acts"><button class="main" onclick="closeModal()">Cerrar</button></div>`, b => {
      const q = b.querySelector('.xv-glos-buscar'); const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      q.oninput = () => b.querySelectorAll('.xv-glos-item').forEach(it => { it.hidden = !norm(it.textContent).includes(norm(q.value)) });
      q.focus();
    });
  }

  // ===================================================== Errores comprensibles
  function errorAmable(e) {
    console.error(e);
    toast('No se pudo completar esa acción. La partida sigue: revisá la mesa y probá de nuevo.', 4200);
  }

  function textosAlternativos() {
    document.querySelectorAll('#game img:not([alt])').forEach(im => {
      const c = im.closest('[data-id]'); const k = c && BY[c.dataset.id];
      im.alt = k ? k.n : 'Carta boca abajo';
    });
  }
  return { verCarta, glosario, errorAmable, render() { crearPanel(); pintarEstado(); textosAlternativos() }, LSg, el };
})();
window.XGuia = XGuia;   // app.js la busca como window.XGuia
