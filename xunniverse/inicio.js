'use strict';
/* =========================================================
   Xunniverse · pantalla de inicio para quien juega por primera vez:
   bienvenida, recorrido de la pantalla, tutorial interactivo y ayuda
   para crear y compartir salas. No toca reglas, IA, red ni partidas.
   Preferencias propias: xv_guia_vista (bienvenida ya vista) y
   xv_guia_coach (guía dentro de la partida).
   Todas las capas flotantes usan la clase .xv-guia-capa.
   ========================================================= */
(() => {
  const { LSg, el } = XGuia;
  const q = s => document.querySelector(s);
  const params = new URLSearchParams(location.search);

  // ===================================================== Bienvenida (primera visita) o invitación (?sala=)
  function bienvenida() {
    const sala = params.get('sala');
    const lobby = q('#lobby'), grid = q('#lobby .lobby-grid');
    if (sala) {
      const aviso = el(`<section class="xv-aviso" role="region" aria-label="Invitación">
        <h2>Te invitaron a la sala <b>${esc(sala.toUpperCase())}</b></h2>
        <ol><li>Escribí tu nombre.</li><li>Elegí un mazo (si no tenés, dejá «Mazo al azar»).</li><li>Tocá <b>Unirme</b>.</li></ol>
        <p class="hint">¿Nunca jugaste? Podés hacer el tutorial antes: tu rival puede esperarte con la sala abierta.</p></section>`);
      grid.before(aviso);
      return;
    }
    if (LSg.get('xv_guia_vista', false)) return;
    const b = el(`<section class="xv-aviso" id="xvBienvenida" role="region" aria-label="Bienvenida">
      <h2>¿Es tu primera vez en Xunniverse?</h2>
      <p>Es un juego de cartas para dos. Bajás cartas como Minerales, con ellos Invocás Personajes y atacás hasta dejar en 0 la Vida de tu rival.</p>
      <div class="xv-aviso-acts"><button class="main" type="button" data-b="tuto">Aprender a jugar</button><button class="ghost" type="button" data-b="tour">Ver cómo se usa esta pantalla</button><button class="ghost" type="button" data-b="no">Ya sé jugar</button></div></section>`);
    grid.before(b);
    b.addEventListener('click', e => {
      const x = e.target.closest('[data-b]'); if (!x) return;
      LSg.set('xv_guia_vista', true); b.remove();
      if (x.dataset.b === 'tuto') tutorial(); else if (x.dataset.b === 'tour') recorrido(); else q('#inName').focus();
    });
  }

  // ===================================================== Recorrido de la pantalla de inicio
  const PASOS_TOUR = [
    ['#inName', 'Tu nombre', 'Es el nombre que ve tu rival en la mesa.'],
    ['#selDeck', 'Tu mazo', 'Cada mazo tiene 35 cartas. Si todavía no armaste uno, elegí «Mazo al azar»: el juego lo arma al empezar.'],
    ['#btnBuilder', 'Armar mazos', 'Acá elegís tus 35 cartas y las guardás en este navegador. También podés copiar o pegar un código de mazo.'],
    ['#btnTuto', 'Aprender a jugar', 'Si nunca jugaste, empezá por acá: el tutorial explica el turno con cartas reales.'],
    ['#btnAI', 'Practicar contra Kotar', 'Partida contra la IA, con las mismas reglas. Ideal para probar un mazo. La guía te va diciendo qué podés hacer.'],
    ['#btnCreate', 'Jugar con un amigo', 'Creás una sala y le pasás el código o el enlace. Tu amigo lo escribe en «Unirme».'],
    ['#lnkRules', 'Reglas', 'Las reglas rápidas se abren acá; al lado está el reglamento completo con glosario.']
  ];
  function recorrido() {
    let i = 0, foco = null;
    const capa = el(`<div class="xv-guia-capa xv-tour" role="dialog" aria-modal="false" aria-labelledby="xvTourT"><div class="xv-tour-caja" tabindex="-1">
      <p class="xv-tour-n" id="xvTourN"></p><h2 id="xvTourT"></h2><p id="xvTourD"></p>
      <div class="xv-tour-acts"><button class="ghost sm" type="button" data-t="prev">Anterior</button><button class="main sm" type="button" data-t="next">Siguiente</button><button class="xv-link" type="button" data-t="fin">Cerrar</button></div></div></div>`);
    document.body.appendChild(capa);
    const caja = capa.querySelector('.xv-tour-caja');
    const cerrar = () => { if (foco) foco.classList.remove('xv-foco'); capa.remove(); removeEventListener('keydown', tecla); removeEventListener('resize', ubicar); q('#btnTour').focus() };
    const tecla = e => { if (e.key === 'Escape') cerrar() };
    function ubicar() {
      if (!foco) return; const r = foco.getBoundingClientRect(); const w = Math.min(340, innerWidth - 24);
      caja.style.width = w + 'px';
      const left = Math.max(12, Math.min(innerWidth - w - 12, r.left));
      const abajo = r.bottom + 12 + caja.offsetHeight < innerHeight;
      caja.style.left = left + 'px'; caja.style.top = (abajo ? r.bottom + 12 : Math.max(12, r.top - caja.offsetHeight - 12)) + 'px';
    }
    function paso() {
      const [sel, t, d] = PASOS_TOUR[i];
      if (foco) foco.classList.remove('xv-foco');
      foco = q(sel); foco.classList.add('xv-foco');
      foco.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      capa.querySelector('#xvTourN').textContent = `${i + 1} de ${PASOS_TOUR.length}`;
      capa.querySelector('#xvTourT').textContent = t; capa.querySelector('#xvTourD').textContent = d;
      capa.querySelector('[data-t=prev]').disabled = i === 0;
      capa.querySelector('[data-t=next]').textContent = i === PASOS_TOUR.length - 1 ? 'Terminar' : 'Siguiente';
      setTimeout(ubicar, 350); ubicar(); caja.focus();
    }
    capa.addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'fin' || (b.dataset.t === 'next' && i === PASOS_TOUR.length - 1)) return cerrar();
      i += b.dataset.t === 'next' ? 1 : -1; paso();
    });
    addEventListener('keydown', tecla); addEventListener('resize', ubicar);
    paso();
  }

  // ===================================================== Tutorial interactivo
  // Ejemplos con cartas reales del juego (datos tomados de cards.json al abrir el tutorial).
  const carta = (id, pie) => { const k = BY[id]; return `<figure class="xv-t-carta"><button type="button" class="xv-t-ver" data-ver="${id}" aria-label="Ver grande: ${esc(k.n)}"><img src="${IMG(id)}" alt="" loading="lazy"></button><figcaption>${pie || esc(k.n)}</figcaption></figure>` };
  function pasosTutorial() {
    const J = BY[43], Bj = BY[39], Ch = BY[77], Ki = BY[24], Ma = BY[5];
    return [
      { t: 'El objetivo', h: `<p>Xunniverse es un duelo de cartas entre dos jugadores. Cada uno empieza con <b>60 de Vida</b>, un mazo de <b>35 cartas</b> y <b>4 cartas en la mano</b>.</p>
        <p>Ganás si la Vida de tu rival llega a <b>0</b>. También pierde quien tiene que robar y ya no le quedan cartas en el mazo.</p>
        <p class="hint">Si no te gusta tu mano inicial, una sola vez, antes de jugar tu primera carta, podés hacer <b>Mulligan</b>: devolvés la mano, se baraja y robás 4 nuevas.</p>` },
      { t: 'Los tipos de carta', h: `<div class="xv-t-fila">${carta(43, '<b>Personaje sin efecto</b><br>Pelea con su Ataque y su Defensa.')}${carta(77, '<b>Personaje con efecto</b><br>Tiene habilidades. También puede ser Mineral.')}${carta(5, '<b>Ubicación</b><br>Un lugar con efectos para tu lado. También puede ser Mineral.')}${carta(14, '<b>Objeto</b><br>Se Equipa a uno de tus Personajes.')}</div>
        <p class="hint">Tocá cualquier carta para verla grande, con todos sus datos.</p>` },
      { t: 'Las fases del turno', h: `<ol class="xv-t-fases">
        <li><b>Inicio.</b> Tus Personajes Caídos se Reaniman (vuelven a estar En pie), tus Minerales se Recargan y robás 1 carta. Quien empieza la partida no roba en su primer turno.</li>
        <li><b>Minerales e Invocación.</b> Bajás cartas a Minerales, Invocás Personajes, jugás tu Ubicación y Equipás un Objeto.</li>
        <li><b>Combate.</b> Cada Personaje En pie puede atacar una vez. Una vez que pasás a Combate, ya no podés Invocar.</li>
        <li><b>Final.</b> Si tenés más de 6 cartas en la mano, descartás hasta quedarte con 6.</li></ol>
        <p class="hint">En la mesa, el panel «Tu turno» te marca en qué fase estás y qué podés hacer.</p>` },
      { t: 'Minerales: la energía para jugar', h: `<p>Los Minerales pagan el <b>Coste</b> de tus cartas. Podés bajar hasta <b>2 cartas por turno</b> a tu Zona de minerales. Cada una aporta el valor que indica.</p>
        <p>Solo pueden ser Mineral los <b>Personajes con efecto</b> y las <b>Ubicaciones</b>.</p>`,
        ej: { p: '¿Cuál de estas cartas podés bajar a Minerales?', cartas: [43, 77, 14],
          ok: 77, bien: `Bien: ${esc(Ch.n)} es un Personaje con efecto, así que puede ser Mineral (aporta ${Ch.m}).`,
          mal: 'Esa no: los Personajes sin efecto y los Objetos no pueden ser Mineral. Buscá el Personaje con efecto.' } },
      { t: 'Invocar y equipar', h: `<p>Para <b>Invocar</b> un Personaje pagás su Coste <b>Agotando</b> Minerales (quedan girados hasta tu próximo turno). El juego elige la combinación que menos sobra y te la muestra antes de confirmar.</p>
        <ul><li>Podés tener hasta <b>5 Personajes</b> en el Campo de batalla.</li><li>Tenés <b>una sola Ubicación</b>: si jugás otra, la anterior se Destruye.</li><li>Podés <b>Equipar un Objeto por turno</b> a uno de tus Personajes. Si ese Personaje queda Caído, sus Objetos se Destruyen.</li></ul>` },
      { t: 'Resonancia', h: `<p>Cada carta tiene una <b>afinidad</b> (un color) y cada Mineral tiene uno o más <b>colores</b>. Si al pagar usás al menos un Mineral del color de la carta, la carta <b>resuena</b> y se activa su línea marcada «(Resonancia)».</p>
        <div class="xv-t-fila">${carta(77, `Vas a Invocar a <b>${esc(Ch.n)}</b><br>Afinidad: ${esc(Ch.af.join(', '))} · Coste ${Ch.c}`)}</div>`,
        ej: { p: `Tenés dos Minerales que alcanzan para pagar. ¿Con cuál resuena ${esc(Ch.n)}?`, cartas: [24, 5],
          pies: { 24: `Mineral ${esc(Ki.mt.join(', '))} · aporta ${Ki.m}`, 5: `Mineral ${esc(Ma.mt.join(', '))} · aporta ${Ma.m}` },
          ok: 24, bien: `Exacto: ${esc(Ki.n)} es un Mineral ${esc(Ki.mt.join(', '))}, igual que la afinidad de ${esc(Ch.n)}. Al pagar, el juego prioriza que resuene.`,
          mal: `Con ese no: ${esc(Ma.n)} es ${esc(Ma.mt.join(', '))} y ${esc(Ch.n)} es ${esc(Ch.af.join(', '))}. Buscá el mismo color.` } },
      { t: 'El combate', h: `<p>Cuando atacás a un Personaje se compara el <b>Ataque</b> del que ataca contra la <b>Defensa</b> del que defiende (con todos los bonos):</p>
        <ul><li>Si el Ataque es mayor, el defensor queda <b>Caído</b>.</li><li>Si el Ataque es menor, el que ataca queda <b>Caído</b>.</li><li>Si empatan, quedan Caídos los dos.</li></ul>`,
        ej: { p: `${esc(J.n)} (Ataque ${J.a}) ataca a ${esc(Bj.n)} (Defensa ${Bj.d}). ¿Qué pasa?`, cartas: [43, 39],
          pies: { 43: `Ataque ${J.a}`, 39: `Defensa ${Bj.d}` },
          opciones: [['def', `${esc(Bj.n)} queda Caído`], ['atk', `${esc(J.n)} queda Caído`], ['dos', 'Quedan Caídos los dos']],
          ok: J.a > Bj.d ? 'def' : J.a < Bj.d ? 'atk' : 'dos', bien: `Así es: ${J.a} contra ${Bj.d}. El Ataque supera la Defensa y el defensor queda Caído.`,
          mal: `Mirá los números: ${J.a} de Ataque contra ${Bj.d} de Defensa.` } },
      { t: 'Caídos y ataques a la Vida', h: `<ul><li>Un Personaje <b>Caído</b> no puede atacar. Si lo atacan, se <b>Destruye</b>. Al empezar tu turno, tus Caídos se Reaniman.</li>
        <li>Si tu rival no tiene Personajes En pie, podés atacar su <b>Vida</b> o su <b>Ubicación</b>.</li>
        <li>En el primer turno de cada jugador <b>nadie ataca</b>.</li>
        <li>Muchos efectos se aplican solos. Los de «Una vez por turno» o «Una vez por partida» los usás desde el menú de la carta o el botón <b>Efectos</b>.</li></ul>` },
      { t: '¡A practicar!', h: `<p>Lo mejor es probarlo. En la partida contra Kotar la guía te va diciendo en qué fase estás y qué podés hacer. Tocá cualquier carta para ver sus opciones o verla grande.</p>
        <label class="xv-lbl" for="xvTutoNombre">Tu nombre para la partida</label><input id="xvTutoNombre" maxlength="20" autocomplete="nickname">
        <p class="hint">Vas a jugar con el mazo que tengas elegido (o uno al azar). Cuando quieras repasar, tenés las <a href="reglas.html" target="_blank" rel="noopener">reglas completas y el glosario</a>.</p>`, final: true }
    ];
  }
  function tutorial() {
    if (typeof BY === 'undefined' || !BY[77]) { toast('Todavía se están cargando las cartas. Probá de nuevo en un momento.'); return }
    const P = pasosTutorial(); let i = 0;
    const d = el(`<dialog class="xv-guia-capa xv-tuto" aria-labelledby="xvTutoT"><div class="xv-tuto-cab"><p class="xv-tuto-n" id="xvTutoN"></p><button type="button" class="xv-link" data-a="cerrar">Salir del tutorial</button></div>
      <div class="xv-tuto-barra" aria-hidden="true"><span id="xvTutoBar"></span></div>
      <h2 id="xvTutoT" tabindex="-1"></h2><div class="xv-tuto-cuerpo" id="xvTutoC"></div>
      <div class="xv-tuto-acts"><button type="button" class="ghost" data-a="prev">Anterior</button><button type="button" class="main" data-a="next">Siguiente</button></div></dialog>`);
    document.body.appendChild(d);
    const fin = () => { d.close(); d.remove(); q('#btnTuto').focus() };
    d.addEventListener('close', () => d.isConnected && d.remove());
    function pintar() {
      const s = P[i];
      d.querySelector('#xvTutoN').textContent = `Paso ${i + 1} de ${P.length}`;
      d.querySelector('#xvTutoBar').style.width = ((i + 1) / P.length * 100) + '%';
      d.querySelector('#xvTutoT').textContent = s.t;
      let h = s.h;
      if (s.ej) {
        const e = s.ej;
        const ops = e.opciones ? `<div class="xv-t-fila">${e.cartas.map(id => carta(id, e.pies && e.pies[id])).join('')}</div><div class="xv-t-ops">${e.opciones.map(([v, t]) => `<button type="button" class="ghost" data-r="${v}">${t}</button>`).join('')}</div>`
          : `<div class="xv-t-fila xv-t-elegir">${e.cartas.map(id => `<figure class="xv-t-carta"><button type="button" data-r="${id}" aria-label="Elegir ${esc(BY[id].n)}"><img src="${IMG(id)}" alt=""></button><figcaption>${e.pies && e.pies[id] ? e.pies[id] : esc(BY[id].n)}</figcaption></figure>`).join('')}</div>`;
        h += `<div class="xv-t-ej"><p><b>Probá:</b> ${e.p}</p>${ops}<p class="xv-t-res" role="status" aria-live="polite"></p></div>`;
      }
      d.querySelector('#xvTutoC').innerHTML = h;
      d.querySelector('[data-a=prev]').disabled = i === 0;
      d.querySelector('[data-a=next]').textContent = s.final ? 'Practicar con guía contra Kotar' : 'Siguiente';
      if (s.final) { const n = d.querySelector('#xvTutoNombre'); n.value = q('#inName').value }
      d.querySelector('#xvTutoC').scrollTop = 0; d.querySelector('#xvTutoT').focus();
    }
    d.addEventListener('click', e => {
      const ver = e.target.closest('[data-ver]'); if (ver) { XGuia.verCarta(+ver.dataset.ver); return }
      const r = e.target.closest('[data-r]');
      if (r) {
        const ej = P[i].ej; const ok = String(ej.ok) === r.dataset.r;
        d.querySelectorAll('[data-r]').forEach(b => b.classList.remove('xv-ok', 'xv-mal'));
        r.classList.add(ok ? 'xv-ok' : 'xv-mal');
        d.querySelector('.xv-t-res').innerHTML = (ok ? '✔ ' : '✘ ') + (ok ? ej.bien : ej.mal);
        d.querySelector('.xv-t-res').className = 'xv-t-res ' + (ok ? 'ok' : 'mal');
        return;
      }
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'cerrar') return fin();
      if (a.dataset.a === 'prev') { i--; return pintar() }
      if (P[i].final) {
        const n = d.querySelector('#xvTutoNombre').value.trim();
        if (!n) { toast('Escribí tu nombre para empezar la partida.'); d.querySelector('#xvTutoNombre').focus(); return }
        q('#inName').value = n; q('#inName').dispatchEvent(new Event('input', { bubbles: true })); q('#inName').dispatchEvent(new Event('change', { bubbles: true }));
        LSg.set('xv_guia_coach', true); LSg.set('xv_guia_vista', true);
        const bv = q('#xvBienvenida'); if (bv) bv.remove();
        fin(); q('#btnAI').click(); return;
      }
      i++; pintar();
    });
    d.showModal(); pintar();
  }

  // ===================================================== Compartir la sala (enlace con ?sala=CÓDIGO)
  function enlaceSala(code) {
    const u = new URL(location.href); u.hash = '';
    const keep = ['local', 'relay']; const p = new URLSearchParams();
    p.set('sala', code); keep.forEach(k => params.has(k) && p.set(k, params.get(k)));
    u.search = p.toString(); return u.toString();
  }
  function compartir() {
    const st = q('#lobbyStatus');
    const ver = () => {
      const b = st.querySelector('b'); if (!b || st.querySelector('.xv-compartir') || !/Pasale este código/.test(st.textContent)) return;
      const code = b.textContent.trim(); if (!/^[A-Z0-9]{4,6}$/.test(code)) return;
      const url = enlaceSala(code);
      const box = el(`<span class="xv-compartir"><span class="xv-lbl">Enlace para tu rival</span><input readonly value="${esc(url)}" aria-label="Enlace de la sala" class="xv-enlace"><span class="xv-compartir-acts"><button type="button" class="main sm" data-c="copiar">Copiar enlace</button>${navigator.share ? '<button type="button" class="ghost sm" data-c="share">Compartir…</button>' : ''}</span><span class="hint">Dejá esta pantalla abierta: la partida empieza sola cuando tu rival se une.</span></span>`);
      st.appendChild(box);
      box.addEventListener('click', async e => {
        const c = e.target.closest('[data-c]'); if (!c) return;
        if (c.dataset.c === 'copiar') {
          try { await navigator.clipboard.writeText(url); toast('Enlace copiado. Mandáselo a tu rival.') }
          catch (err) { const i = box.querySelector('input'); i.focus(); i.select(); toast('Seleccioné el enlace: copialo con Ctrl+C (o mantené apretado en el celular).') }
        } else { try { await navigator.share({ title: 'Xunniverse', text: `¡Jugá conmigo a Xunniverse! Sala ${code}`, url }) } catch (err) { } }
      });
    };
    new MutationObserver(ver).observe(st, { childList: true, subtree: true });
  }

  // ===================================================== arranque
  q('#btnTuto').addEventListener('click', tutorial);
  q('#btnTour').addEventListener('click', recorrido);
  bienvenida(); compartir();
  window.XInicio = { tutorial, recorrido };
})();
