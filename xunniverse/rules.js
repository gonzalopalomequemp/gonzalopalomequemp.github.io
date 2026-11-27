'use strict';
/* =========================================================
   Xunniverse · reglas en juego (fase 2)
   Estado de un jugador (P):
     { name, life, deck, hand, field:[F], mins:[{u,id,tap}], loc, disc,
       used:{}, turn:{n, mins, eq, inv, phase}, first, over }
   F (Personaje en juego):
     { u, id, fallen, t (turno en que entró), eq:[{u,id}], tmp:[{a,d,until}],
       res (resonó), atks, rush, stolen, back, noRe }
   El rival se ve como «O» (lo que publica: estadísticas ya calculadas).
   «env» es el entorno: P, O, turnN, log, req (pedido al rival), ask
   (pregunta con respuesta), sync, pick (elegir), confirm, bot.
   ========================================================= */
const XR = (() => {
  const B = id => XE.BY[id];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CN = id => `<b>${esc(B(id).n)}</b>`;
  const NM = P => `<b>${esc(P.name)}</b>`;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
  const val = id => { const c = B(id); return c.t === 'P' ? (c.a || 0) + (c.d || 0) + (c.c || 0) * .6 + (c.cl === 'Con efecto' ? 4 : 0) : (c.c || 6) + 6 };
  const inName = (id, names) => names.some(n => XE.nameIs(B(id).n, n));

  function newPlayer(name) { return { name, life: 60, deck: [], hand: [], field: [], mins: [], loc: null, disc: [], used: {}, turn: { n: 0, mins: 0, eq: 0, inv: 0, phase: 'main' }, first: false, over: false } }

  /* ---------- fuentes de efectos activas ---------- */
  // devuelve [{e, card, F (portador o el propio), src:'field'|'eq'|'loc'|'disc'|'mins'|'hand', obj}]
  function sources(P) {
    const out = [];
    for (const F of P.field) {
      for (const e of B(F.id).E) if (e.zone === 'field' || e.zone === 'res') out.push({ e, card: B(F.id), F, src: 'field', entry: F });
      for (const o of F.eq) for (const e of B(o.id).E) if (e.zone === 'field') out.push({ e, card: B(o.id), F, src: 'eq', entry: o });
    }
    if (P.loc) for (const e of B(P.loc.id).E) if (e.zone === 'loc') out.push({ e, card: B(P.loc.id), F: null, src: 'loc', entry: P.loc });
    for (const c of P.disc) for (const e of B(c.id).E) if (e.zone === 'disc') out.push({ e, card: B(c.id), F: null, src: 'disc', entry: c });
    for (const c of P.mins) for (const e of B(c.id).E) if (e.zone === 'mins') out.push({ e, card: B(c.id), F: null, src: 'mins', entry: c });
    return out
  }
  // ¿se cumple la condición?
  function condOk(cond, P, O, F) {
    if (!cond) return true;
    const ownField = P.field, oppField = (O && O.field) || [];
    switch (cond.t) {
      case 'inField': {
        const has = fl => fl.some(x => inName(x.id, cond.names) && (!cond.up || !x.fallen));
        return cond.side === 'opp' ? has(oppField) : cond.side === 'any' ? (has(ownField) || has(oppField)) : has(ownField)
      }
      case 'loc': return !!(P.loc && inName(P.loc.id, cond.names));
      case 'hasLoc': return !!P.loc;
      case 'eqNamed': return cond.any ? P.field.some(x => x.eq.some(o => inName(o.id, cond.names))) : !!(F && F.eq.some(o => inName(o.id, cond.names)));
      case 'holderIs': return !!(F && inName(F.id, cond.names));
      case 'holderAf': return !!(F && B(F.id).af.includes(cond.af));
      case 'holderUp': return !!(F && !F.fallen);
      case 'inDisc': return P.disc.some(c => inName(c.id, cond.names));
      case 'lifeLess': return O ? P.life < O.life : false;
      case 'lifeMax': return P.life <= cond.n;
      case 'oppHasEq': return oppField.some(x => (x.eq || []).length);
      case 'ownUp': return P.field.some(x => !x.fallen && x !== F && (!cond.af || B(x.id).af.includes(cond.af)));
      case 'minColors': return new Set(P.mins.flatMap(x => B(x.id).mt)).size >= cond.n;
      case 'anyFallen': return P.field.some(x => x.fallen) || oppField.some(x => x.fallen);
      case 'ownEqUp': return P.field.some(x => !x.fallen && x.eq.some(o => inName(o.id, cond.names)));
      default: return false
    }
  }
  // a qué Personajes propios alcanza un efecto
  function targetsOf(tgt, s, P) {
    switch (tgt.t) {
      case 'self': return s.F && s.src === 'field' ? [s.F] : [];
      case 'holder': return s.F ? [s.F] : [];
      case 'own': return P.field.filter(x => (!tgt.notSelf || x !== s.F) && (!tgt.af || B(x.id).af.includes(tgt.af)) && (!tgt.cl || B(x.id).cl === tgt.cl) && (!tgt.noEq || !x.eq.length));
      case 'all': return P.field;
      case 'named': return P.field.filter(x => inName(x.id, tgt.names));
      default: return []
    }
  }
  /* ---------- estadísticas de mis Personajes ---------- */
  function stats(P, O) {
    const st = new Map();
    for (const F of P.field) {
      const c = B(F.id); st.set(F.u, { A: c.a || 0, D: c.d || 0, noAtk: false, rush: !!F.rush, twice: false, twiceOnce: false, direct: false, directOnce: null, noFx: false, noDestroy: false, noAttack: false, canAttack: false, noFallAtk: false });
      const s = st.get(F.u);
      for (const t of F.tmp) { s.A += t.a || 0; s.D += t.d || 0 }
      if (F.res) for (const e of c.E) { if (e.kind === 'resStat') { s.A += e.b.a; s.D += e.b.d } if (e.kind === 'resRule' && e.rule === 'rush' && F.t === P.turn.n) s.rush = true }
      if (F.prot && F.prot >= P.turn.n) s.noDestroy = true;
    }
    const apply = (list, b) => list.forEach(F => { const s = st.get(F.u); if (s) { s.A += b.a || 0; s.D += b.d || 0 } });
    const handle = (s, Pown, isOpp) => {
      const e = s.e; if (!condOk(e.cond, Pown, isOpp ? null : O, s.F)) return;
      if (e.kind === 'stat') {
        if (isOpp && e.tgt.t !== 'all') return;
        let list = isOpp ? P.field : targetsOf(e.tgt, s, P);
        if (e.tgt.t === 'self' && s.src === 'eq') list = [];
        let b = e.b;
        for (const sub of e.subs || []) if (s.F && inName(s.F.id, sub.names) && sub.b) b = sub.repl ? sub.b : { a: b.a + sub.b.a, d: b.d + sub.b.d };
        apply(list, b)
      } else if (!isOpp && e.kind === 'rule' && e.tgt) {
        const list = targetsOf(e.tgt, s, P);
        if (e.alsoStat) apply(list, e.alsoStat);
        for (const F of list) {
          const x = st.get(F.u); if (!x) continue;
          if (e.rule === 'noAtk') x.noAtk = true;
          if (e.rule === 'rush') x.rush = true;
          if (e.rule === 'twice') { if (e.once === 'game') x.twiceOnce = true; else x.twice = true }
          if (e.rule === 'direct') { x.direct = true; x.directOnce = e.once ? { key: key(s), once: e.once } : null }
          if (e.rule === 'noFxDestroy') x.noFx = true;
          if (e.rule === 'noDestroy') x.noDestroy = true;
          if (e.rule === 'noAttack') x.noAttack = true;
          if (e.rule === 'canAttack') x.canAttack = true;
          if (e.rule === 'noFallAtk') x.noFallAtk = true;
        }
      } else if (!isOpp && e.kind === 'statPerColor' && s.F && s.src === 'field') {
        const n = new Set(P.mins.flatMap(x => B(x.id).mt)).size; apply([s.F], { a: e.a * n, d: e.d * n })
      } else if (!isOpp && e.kind === 'statPerEq' && s.F && s.src === 'field') apply([s.F], { a: e.a * s.F.eq.length, d: 0 });
    };
    for (const s of sources(P)) handle(s, P, false);
    if (O && O.srcIds) for (const id of O.srcIds) for (const e of B(id).E) if (e.kind === 'stat' && e.tgt && e.tgt.t === 'all' && !e.cond) handle({ e, F: null, src: 'opp' }, P, true);
    for (const x of st.values()) { if (x.canAttack) x.noAttack = false; x.D = Math.max(0, x.D); x.A = Math.max(0, x.A) }
    return st
  }
  const key = s => `${s.entry ? s.entry.u : s.card.id}:${s.e.idx}`;
  const usedOk = (P, k, once) => !once || (once === 'game' ? !P.used[k] : P.used[k] !== P.turn.n);
  const markUsed = (P, k, once) => { if (once) P.used[k] = once === 'game' ? 'game' : P.turn.n };

  /* ---------- lo que publico para el rival ---------- */
  function pub(P, O, extra) {
    const st = stats(P, O);
    return Object.assign({
      name: P.name, life: P.life, hand: P.hand.length, deck: P.deck.length, disc: P.disc.map(c => c.id),
      field: P.field.map(F => { const s = st.get(F.u); return { u: F.u, id: F.id, fallen: F.fallen, eq: F.eq.map(o => o.id), A: s.A, D: s.D, noAtk: s.noAtk, stolen: !!F.stolen } }),
      mins: P.mins.map(x => ({ u: x.u, id: x.id, tap: x.tap })), loc: P.loc ? { u: P.loc.u, id: P.loc.id } : null,
      avail: sum(P.mins.filter(x => !x.tap).map(x => minVal(P, x))), turnN: P.turn.n, phase: P.turn.phase,
      srcIds: [...(P.loc ? [P.loc.id] : []), ...P.field.map(F => F.id)]
    }, extra || {})
  }

  /* ---------- Minerales y costes ---------- */
  function minVal(P, x) {
    let v = B(x.id).m || 0;
    for (const s of sources(P)) if (s.e.kind === 'minBonus' && (!s.e.cond || condOk(s.e.cond, P, null, null)) && B(x.id).mt.includes(s.e.af)) v += s.e.n;
    return v
  }
  function mineralLimit(P) { return 2 + (P.loc && B(P.loc.id).E.some(e => e.kind === 'extraMin') ? 1 : 0) }
  function canMineral(P, c, myTurn) {
    const k = B(c.id); if (!myTurn) return 'No es tu turno.'; if (P.turn.phase !== 'main') return 'Solo en la fase de Minerales e Invocación.';
    if (!(k.t === 'U' || (k.t === 'P' && k.cl === 'Con efecto'))) return 'Solo los Personajes con efecto y las Ubicaciones pueden ser Mineral.';
    if (P.turn.mins >= mineralLimit(P)) return `Ya bajaste ${P.turn.mins} cartas a Minerales este turno.`;
    return null
  }
  function costOf(P, O, card, fromHand = true) {
    let c = card.c || 0;
    if (fromHand) for (const e of card.E) {
      if (e.kind === 'costMinus' && condOk(e.cond, P, O, null)) c = Math.max(0, c - e.n);
      if (e.kind === 'costHalfSelf' && condOk(e.cond, P, O, null)) c = Math.ceil(c / 2);
    }
    if (card.t === 'P' && P.loc && B(P.loc.id).E.some(e => e.kind === 'costHalf')) c = Math.ceil(c / 2);
    return c
  }
  function invokeLimit(P) { return P.loc && B(P.loc.id).E.some(e => e.kind === 'oneInvoke') ? 1 : 99 }
  // combinaciones de pago: la de menor sobrante que alcance, priorizando resonar
  function payInfo(P, sel, card) {
    let tot = 0, res = false, wildUsed = null;
    for (const x of sel) {
      tot += minVal(P, x);
      if (card.af.length && B(x.id).mt.some(c => card.af.includes(c))) res = true;
      const w = B(x.id).E.find(e => e.kind === 'wildMin'); if (w && usedOk(P, 'wild:' + x.u, 'turn')) { tot += w.n; if (card.af.length) res = true; wildUsed = x.u }
    }
    return { tot, res, wildUsed }
  }
  function bestPay(P, card, cost) {
    const avail = P.mins.filter(x => !x.tap); if (cost <= 0) return { sel: [], tot: 0, res: false };
    const n = Math.min(avail.length, 15); let best = null;
    for (let k = 1; k < (1 << n); k++) {
      const sel = avail.filter((x, i) => k & (1 << i)); const r = payInfo(P, sel, card); if (r.tot < cost) continue;
      const sc = [r.res ? 0 : 1, r.tot - cost, sel.length];
      if (!best || sc[0] < best.sc[0] || (sc[0] === best.sc[0] && (sc[1] < best.sc[1] || (sc[1] === best.sc[1] && sc[2] < best.sc[2])))) best = { sel, sc, tot: r.tot, res: r.res }
    }
    return best
  }
  function canInvoke(P, O, c, myTurn) {
    const k = B(c.id); if (!myTurn) return 'No es tu turno.'; if (P.turn.phase !== 'main') return 'Solo se Invoca en la fase de Minerales e Invocación.';
    if (k.t === 'P' && P.field.length >= 5) return 'El Campo de batalla ya tiene 5 Personajes.';
    if (k.t === 'P' && P.turn.inv >= invokeLimit(P)) return 'Tu Ubicación solo permite Invocar un Personaje por turno.';
    const cost = costOf(P, O, k); if (cost > 0 && !bestPay(P, k, cost)) return `No te alcanza el Mineral (coste ${cost}).`;
    return null
  }
  function canEquip(P, obj, F, myTurn) {
    if (!myTurn) return 'No es tu turno.'; if (P.turn.phase !== 'main') return 'Solo se Equipa en la fase de Minerales e Invocación.';
    if (P.turn.eq >= 1) return 'Ya Equipaste un Objeto este turno.';
    if (!F) return null;
    for (const e of B(obj.id).E) {
      if (e.kind === 'rule' && e.rule === 'eqMinCost' && (B(F.id).c || 0) < e.n) return `Solo puede Equiparse a un Personaje de coste ${e.n} o más.`;
      if (e.kind === 'rule' && e.rule === 'eqNeeds' && !F.eq.some(o => inName(o.id, e.names))) return `Solo puede Equiparse a un Personaje que tenga ${e.names.join(' o ')}.`;
    }
    return null
  }

  /* ---------- movimientos básicos ---------- */
  function draw(env, n = 1, quiet) {
    const P = env.P; let got = 0;
    for (let i = 0; i < n; i++) { if (!P.deck.length) { env.log(`${NM(P)} debe Robar con el mazo vacío: pierde al final del turno.`, 'sys'); P.deckOut = true; break } P.hand.push(P.deck.shift()); got++ }
    if (!quiet && got) env.log(`${NM(P)} roba ${got === 1 ? 'una carta' : got + ' cartas'}.`)
  }
  function changeLife(env, d, why = '') {
    const P = env.P; if (!d) return; P.life += d;
    env.log(`${NM(P)} ${d < 0 ? 'pierde' : 'gana'} ${Math.abs(d)} de Vida${why} → <b>${P.life}</b>.`);
    if (P.life <= 0 && !P.over) { P.over = true; env.lost && env.lost(`${P.name} se quedó sin Vida.`) }
  }
  function toDisc(P, F) { for (const o of F.eq) P.disc.push({ u: o.u, id: o.id }); F.eq = []; if (!F.stolen) P.disc.push({ u: F.u, id: F.id }) }
  function placeField(P, c, extra) { const F = Object.assign({ u: c.u, id: c.id, fallen: false, t: P.turn.n, eq: [], tmp: [], res: false, atks: 0, rush: false }, extra || {}); P.field.push(F); return F }

  // destruir uno de mis Personajes (con protecciones y reemplazos)
  async function destroyOwn(env, F, src = 'effect') {
    const P = env.P; if (!P.field.includes(F)) return false; const st = stats(P, env.O).get(F.u);
    if (st.noDestroy) { env.log(`${CN(F.id)} no puede ser Destruido.`); return false }
    if (src === 'effect' && st.noFx) { env.log(`${CN(F.id)} no puede ser Destruido por efectos de cartas.`); return false }
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'repl') continue;
      if (e.self && s.F === F && e.repl === 'hand') { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); P.hand.push({ u: F.u, id: F.id }); env.log(`${CN(F.id)} iba a ser Destruido: vuelve a la mano de ${NM(P)}.`); return false }
      if (e.any && e.repl === 'fall' && usedOk(P, key(s), e.once) && !F.fallen) {
        if (await env.confirm(`¿Usar ${B(s.card.id).n} para que ${B(F.id).n} quede Caído en vez de Destruido?`, true)) { markUsed(P, key(s), e.once); await fallOwn(env, F, 'effect'); env.log(`${CN(s.card.id)}: ${CN(F.id)} queda Caído en lugar de ser Destruido.`); return false }
      }
    }
    P.field.splice(P.field.indexOf(F), 1); toDisc(P, F);
    if (F.stolen) env.req({ act: 'addDisc', id: F.id, u: F.u });
    env.log(`${CN(F.id)} se Destruye.`);
    for (const s of sources(P)) if (s.e.kind === 'onOwnDestroyed' && usedOk(P, key(s), s.e.once)) { markUsed(P, key(s), s.e.once); env.log(`Efecto de ${CN(s.card.id)}:`); await runOps(env, s.e.ops, s) }
    return true
  }
  async function fallOwn(env, F, src = 'effect', by = null) {
    const P = env.P; if (!P.field.includes(F) || F.fallen) return;
    // Nobi: volver a la mano en lugar de quedar Caído
    if (src === 'combat') for (const e of B(F.id).E) if (e.kind === 'manual' && /va a quedar Ca[ií]do en combate, puedes devolverlo a tu mano/i.test(e.text)) {
      const k = `${F.u}:${e.idx}`; if (usedOk(P, k, 'turn') && await env.confirm(`¿Devolver a ${B(F.id).n} a tu mano en lugar de que quede Caído?`, true)) { markUsed(P, k, 'turn'); P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); P.hand.push({ u: F.u, id: F.id }); env.log(`${CN(F.id)} vuelve a la mano de ${NM(P)} en lugar de quedar Caído.`); return }
    }
    F.fallen = true; let t = `${CN(F.id)} queda Caído`;
    if (F.eq.length) { t += ` y ${F.eq.length > 1 ? 'sus Objetos se Destruyen' : `su Objeto ${CN(F.eq[0].id)} se Destruye`}`; for (const o of F.eq) P.disc.push(o); F.eq = [] }
    env.log(t + '.');
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'onOwnFall') continue;
      if (e.self && s.F !== F) continue; if (e.cl && B(F.id).cl !== e.cl) continue; if (src !== 'combat') continue;
      if (!usedOk(P, key(s), e.once)) continue; markUsed(P, key(s), e.once);
      env.log(`Efecto de ${CN(s.card.id)}:`); await runOps(env, e.ops, Object.assign({}, s, { by }))
    }
    env.req({ act: 'oppFell' })   // por si el rival tiene efectos «cuando un Personaje rival quede Caído»
  }

  /* ---------- elegir objetivos ---------- */
  const oppField = env => (env.O && env.O.field) || [];
  async function pickOne(env, title, items, optional = true) { if (!items.length) { env.note && env.note('No hay objetivos válidos.'); return null } const r = await env.pick(title, items, { min: 1, max: 1, optional }); return r && r.length ? r[0] : null }
  const itemOpp = f => ({ id: f.id, u: f.u, label: B(f.id).n, score: val(f.id) + (f.fallen ? 0 : 3), side: 'opp', ref: f });
  const itemOwn = F => ({ id: F.id, u: F.u, label: B(F.id).n, score: val(F.id), side: 'own', ref: F });
  const matchSpec = (c, sp, anyCost) => sp.some(s => s.name ? XE.nameIs(c.n, s.name) : (c.t === s.type && (!s.cl || c.cl === s.cl) && (!s.af || c.af.includes(s.af)) && (anyCost || !s.max || (c.c || 0) <= s.max)));

  /* ---------- ejecutar efectos ---------- */
  async function runOps(env, ops, s, mods = {}) {
    const P = env.P; const self = s && s.F;
    for (const o0 of ops) {
      const o = Object.assign({}, o0);
      if (mods.max && o.max) o.max = mods.max; if (mods.n && o.n) o.n = mods.n;
      switch (o.op) {
        case 'search': {
          const items = P.deck.filter(c => matchSpec(B(c.id), o.spec, mods.anyCost)).map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: val(c.id) }));
          const it = await pickOne(env, 'Buscar en tu mazo', items); shuffle(P.deck);
          if (!it) { env.log(`${NM(P)} Busca en su mazo y no toma ninguna carta.`); break }
          const c = P.deck.splice(P.deck.findIndex(x => x.u === it.u), 1)[0];
          if (o.invoke && B(c.id).t === 'P' && P.field.length < 5) { placeField(P, c); env.log(`${NM(P)} Busca ${CN(c.id)} y lo Invoca sin coste.`); await onInvoked(env, P.field[P.field.length - 1], false) }
          else { P.hand.push(c); env.log(`${NM(P)} Busca ${CN(c.id)} en su mazo y lo pone en su mano.`) }
          break
        }
        case 'oppLife': env.req({ act: 'life', n: o.n }); break;
        case 'myLife': changeLife(env, o.n); break;
        case 'oppDiscard': env.req({ act: 'discardRandom', n: o.n }); break;
        case 'draw': draw(env, o.n); break;
        case 'oppDraw': if (!mods.noOppDraw) env.req({ act: 'draw', n: o.n }); break;
        case 'destroyOppLoc': if (env.O && env.O.loc) env.req({ act: 'destroyLoc', u: env.O.loc.u, src: 'effect' }); else env.note && env.note('El rival no tiene Ubicación.'); break;
        case 'destroyOpp': {
          const items = oppField(env).filter(f => (o.fallen == null || !!f.fallen === o.fallen) && (!o.max || (B(f.id).c || 0) <= o.max)).map(itemOpp);
          if (o.all) { items.forEach(it => env.req({ act: 'destroy', u: it.u, src: 'effect' })); if (!items.length) env.note && env.note('No hay Personajes para Destruir.'); break }
          const it = await pickOne(env, 'Destruir un Personaje rival', items); if (it) env.req({ act: 'destroy', u: it.u, src: 'effect' }); break
        }
        case 'fallOpp': {
          let items = oppField(env).filter(f => !f.fallen && (!o.max || (B(f.id).c || 0) <= o.max)).map(itemOpp);
          if (o.highest) { items.sort((a, b) => (B(b.id).c || 0) - (B(a.id).c || 0)); items = items.slice(0, 1); if (items[0]) env.req({ act: 'fall', u: items[0].u, src: 'effect' }); break }
          if (o.all) { items.forEach(it => env.req({ act: 'fall', u: it.u, src: 'effect' })); break }
          const it = await pickOne(env, 'Dejar Caído a un Personaje rival', items); if (it) env.req({ act: 'fall', u: it.u, src: 'effect' }); break
        }
        case 'recharge': {
          const tapped = P.mins.filter(x => x.tap && (!o.af || B(x.id).mt.some(c => o.af.includes(c)))).sort((a, b) => minVal(P, b) - minVal(P, a));
          const n = Math.min(o.n, tapped.length); tapped.slice(0, n).forEach(x => x.tap = false);
          env.log(`${NM(P)} Recarga ${n === 0 ? 'ningún Mineral' : n === 1 ? '1 Mineral' : n + ' Minerales'}.`); break
        }
        case 'tapOpp': env.req({ act: 'tapMin', n: o.n }); break;
        case 'reanimate': {
          let fl = P.field.filter(F => F.fallen && !F.noRe && (!o.names || inName(F.id, o.names)));
          if (o.all) { fl.forEach(F => F.fallen = false); env.log(`${NM(P)} Reanima ${fl.length} Personaje${fl.length === 1 ? '' : 's'}.`); break }
          const it = await pickOne(env, 'Reanimar un Personaje propio', fl.map(itemOwn)); if (it) { it.ref.fallen = false; env.log(`${CN(it.id)} se Reanima.`) } break
        }
        case 'bounce': {
          let items = oppField(env).filter(f => (!o.up || !f.fallen) && (o.who !== 'fallen' || f.fallen) && (B(f.id).c || 0) <= o.max).map(itemOpp);
          if (o.who === 'fallen') items = items.concat(P.field.filter(F => F.fallen && (B(F.id).c || 0) <= o.max).map(x => Object.assign(itemOwn(x), { score: -5 })));
          const it = await pickOne(env, 'Devolver un Personaje a la mano de su dueño', items); if (!it) break;
          if (it.side === 'opp') env.req({ act: 'toHand', u: it.u }); else { const F = it.ref; P.field.splice(P.field.indexOf(F), 1); for (const x of F.eq) P.disc.push(x); P.hand.push({ u: F.u, id: F.id }); env.log(`${CN(F.id)} vuelve a la mano de ${NM(P)}.`) }
          break
        }
        case 'freeInvoke': case 'payInvoke': {
          const zones = { hand: P.hand, deck: P.deck, disc: P.disc }; const items = [];
          for (const z of o.from) for (const c of zones[z]) { const k = B(c.id); if (k.t !== 'P' && !(o.spec.name && k.t === 'U')) continue; if (o.spec.name && !XE.nameIs(k.n, o.spec.name)) continue; if (o.spec.af && !k.af.includes(o.spec.af)) continue; if (o.spec.cl && k.cl !== o.spec.cl) continue; if (o.spec.max && (k.c || 0) > o.spec.max) continue; if (o.op === 'payInvoke' && !bestPay(P, k, costOf(P, env.O, k, false))) continue; items.push({ id: c.id, u: c.u, label: `${k.n} (${z === 'hand' ? 'mano' : z === 'deck' ? 'mazo' : 'descartes'})`, score: val(c.id), z }) }
          if (P.field.length >= 5) { env.note && env.note('El Campo de batalla está lleno.'); break }
          const it = await pickOne(env, o.op === 'payInvoke' ? 'Invocar pagando su coste' : 'Invocar sin coste', items); if (!it) break;
          const arr = zones[it.z]; const c = arr.splice(arr.findIndex(x => x.u === it.u), 1)[0]; if (it.z === 'deck') shuffle(P.deck);
          if (o.op === 'payInvoke') { const k = B(c.id); const pay = bestPay(P, k, costOf(P, env.O, k, false)); pay.sel.forEach(x => x.tap = true) }
          if (B(c.id).t === 'U') { placeLoc(env, c); env.log(`${NM(P)} pone en juego ${CN(c.id)} sin coste.`) }
          else { const F = placeField(P, c); env.log(`${NM(P)} Invoca ${CN(c.id)} ${o.op === 'payInvoke' ? 'pagando su coste' : 'sin coste'} desde ${it.z === 'hand' ? 'su mano' : it.z === 'deck' ? 'su mazo' : 'sus descartes'}.`); await onInvoked(env, F, false) }
          break
        }
        case 'tempSelf': case 'tempChoice': {
          const F = self; if (!F || !P.field.includes(F)) break; let b = o.b;
          if (o.op === 'tempChoice') { const it = await pickOne(env, 'Elegí el bono', o.opts.map((x, i) => ({ label: x.a ? `+${x.a} de Ataque` : `+${x.d} de Defensa`, score: x.a ? 2 : 1, i })), false); b = o.opts[it ? it.i : 0] }
          F.tmp.push({ a: b.a, d: b.d, until: P.turn.n + (o.two ? 2 : 0) }); env.log(`${CN(F.id)} gana ${b.a ? '+' + b.a + ' de Ataque' : ''}${b.a && b.d ? ' y ' : ''}${b.d ? '+' + b.d + ' de Defensa' : ''} hasta el final ${o.two ? 'del siguiente turno de ' + esc(P.name) : 'del turno'}.`); break
        }
        case 'tempOwn': {
          const it = await pickOne(env, 'Elegí un Personaje propio', P.field.filter(F => !F.fallen).map(itemOwn)); if (!it) break;
          it.ref.tmp.push({ a: o.b.a, d: o.b.d, until: P.turn.n }); env.log(`${CN(it.id)} gana ${o.b.a ? '+' + o.b.a + ' de Ataque' : ''}${o.b.a && o.b.d ? ' y ' : ''}${o.b.d ? '+' + o.b.d + ' de Defensa' : ''} hasta el final del turno.`); break
        }
        case 'grantRush': {
          const it = await pickOne(env, 'Elegí el Personaje que puede atacar este turno', P.field.filter(F => F.t === P.turn.n && !F.fallen && (!o.max || (B(F.id).c || 0) <= o.max) && (!o.af || B(F.id).af.includes(o.af))).map(itemOwn));
          if (it) { it.ref.rush = true; env.log(`${CN(it.id)} puede atacar este turno.`) } break
        }
        case 'rushSelf': if (self) { self.rush = true } break;
        case 'oppSacrifice': env.req({ act: 'sacrifice' }); break;
        case 'destroyTarget': if (s && s.target) env.req({ act: 'destroy', u: s.target.u, src: 'effect' }); break;
        case 'fallAttacker': if (s && s.by) env.req({ act: 'fall', u: s.by.u, src: 'effect' }); break;
      }
    }
  }
  function placeLoc(env, c) { const P = env.P; if (P.loc) { env.log(`${CN(P.loc.id)} se Destruye: entra una Ubicación nueva.`); P.disc.push(P.loc) } P.loc = { u: c.u, id: c.id } }

  // al Invocar: efectos «Al Invocar» y los de Resonancia
  async function onInvoked(env, F, res) {
    const card = B(F.id); F.res = !!res;
    const mods = {}; if (res) for (const e of card.E) if (e.kind === 'resMod') Object.assign(mods, e.mod);
    for (const e of card.E) {
      if (e.kind !== 'invoke') continue; if (e.res && !res) continue;
      if (e.optional && !(await env.confirm(`¿Usar el efecto de ${card.n}?\n${e.text.replace(/^\([^)]*\)\s*/, '')}`, true))) continue;
      env.log(`Efecto de ${CN(F.id)}${e.res ? ' (Resonancia)' : ''}:`);
      await runOps(env, e.ops, { e, card, F, src: 'field', entry: F }, mods)
    }
  }

  /* ---------- acciones del turno ---------- */
  async function toMineral(env, c) {
    const P = env.P; P.hand.splice(P.hand.indexOf(c), 1); P.mins.push({ u: c.u, id: c.id, tap: false }); P.turn.mins++;
    const k = B(c.id); env.log(`${NM(P)} baja ${CN(c.id)} a su Zona de minerales (+${k.m} ${k.mt.length ? k.mt.join('/').toLowerCase() : 'sin color'}).`)
  }
  async function invoke(env, c, sel) {
    const P = env.P, k = B(c.id); const cost = costOf(P, env.O, k);
    const info = payInfo(P, sel, k); if (info.tot < cost) return false;
    sel.forEach(x => x.tap = true); if (info.wildUsed) markUsed(P, 'wild:' + info.wildUsed, 'turn');
    P.hand.splice(P.hand.indexOf(c), 1);
    if (k.t === 'U') { placeLoc(env, c); env.log(`${NM(P)} juega la Ubicación ${CN(c.id)} pagando ${info.tot} de Mineral.`); return true }
    const F = placeField(P, c); P.turn.inv++;
    env.log(`${NM(P)} Invoca ${CN(c.id)} pagando ${info.tot} de Mineral${cost !== (k.c || 0) ? ` (coste ${cost})` : ''}${info.res && k.af.length ? ' · <span class="res">resuena</span>' : ''}.`);
    env.sync(); await onInvoked(env, F, info.res && k.af.length > 0); return true
  }
  async function equip(env, obj, F) {
    const P = env.P; P.hand.splice(P.hand.indexOf(obj), 1); F.eq.push({ u: obj.u, id: obj.id }); P.turn.eq++;
    env.log(`${NM(P)} Equipa ${CN(obj.id)} a ${CN(F.id)}.`);
    for (const e of B(obj.id).E) if (e.kind === 'equip') { if (e.optional && !(await env.confirm(`¿Usar el efecto de ${B(obj.id).n}?`, true))) continue; await runOps(env, e.ops, { e, card: B(obj.id), F, src: 'eq', entry: obj }) }
  }
  // efectos que se pueden usar desde el menú
  function usable(P, O, myTurn) {
    const out = [];
    const add = (s, entry) => {
      const e = s.e; const k = key(s);
      if (e.kind === 'act') {
        const ok = myTurn && condOk(e.cond, P, O, s.F) && usedOk(P, k, e.once) && costPayable(P, e.cost, s);
        out.push({ s, key: k, auto: true, ok, why: !myTurn ? 'Solo en tu turno.' : !usedOk(P, k, e.once) ? (e.once === 'game' ? 'Ya lo usaste en esta partida.' : 'Ya lo usaste este turno.') : !condOk(e.cond, P, O, s.F) ? 'No se cumple la condición.' : !costPayable(P, e.cost, s) ? 'No podés pagar su coste.' : '' })
      } else if (e.kind === 'manual' && !e.note) {
        const once = /Una vez por partida/i.test(e.text) ? 'game' : /Una vez por turno/i.test(e.text) ? 'turn' : null;
        const ownTurnOnly = e.act; const ok = (!ownTurnOnly || myTurn) && usedOk(P, k, once);
        out.push({ s, key: k, auto: false, once, ok, why: !ok ? (ownTurnOnly && !myTurn ? 'Solo en tu turno.' : 'Ya lo usaste.') : '' })
      } else if (e.kind === 'manual' && e.note && e.trig !== undefined) {
        out.push({ s, key: k, auto: false, once: null, ok: true, why: '' })
      }
    };
    for (const s of sources(P)) if (s.src !== 'mins') add(s);
    return out
  }
  function costPayable(P, cost, s) {
    if (!cost) return true;
    switch (cost.c) {
      case 'discard': return P.hand.length >= cost.n;
      case 'life': return P.life > cost.n;
      case 'fallOwn': return P.field.some(F => !F.fallen && (!cost.other || F !== s.F));
      case 'destroyThis': return true;
      case 'destroyOwn': return P.field.some(F => F !== s.F);
      case 'destroyOwnFallen': return P.field.some(F => F.fallen);
      case 'tapOwnAf': return P.mins.some(x => !x.tap && B(x.id).mt.includes(cost.af));
    }
    return false
  }
  async function payCost(env, cost, s) {
    const P = env.P; if (!cost) return true;
    switch (cost.c) {
      case 'discard': { const r = await env.pick(`Descartá ${cost.n} carta${cost.n > 1 ? 's' : ''} para pagar`, P.hand.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: -val(c.id) })), { min: cost.n, max: cost.n, optional: true }); if (!r || r.length < cost.n) return false; r.forEach(it => { const c = P.hand.splice(P.hand.findIndex(x => x.u === it.u), 1)[0]; P.disc.push(c) }); env.log(`${NM(P)} Descarta ${r.map(it => CN(it.id)).join(', ')} para pagar el efecto.`); return true }
      case 'life': changeLife(env, -cost.n, ' para pagar el efecto'); return true;
      case 'fallOwn': { const it = await pickOne(env, 'Elegí el Personaje propio que queda Caído', P.field.filter(F => !F.fallen && (!cost.other || F !== s.F)).map(F => Object.assign(itemOwn(F), { score: -val(F.id) }))); if (!it) return false; await fallOwn(env, it.ref, 'effect'); return true }
      case 'destroyThis': {
        if (s.src === 'loc') { env.log(`${NM(P)} Destruye ${CN(P.loc.id)}.`); P.disc.push(P.loc); P.loc = null; return true }
        if (s.src === 'eq') { const F = s.F; F.eq.splice(F.eq.indexOf(s.entry), 1); P.disc.push(s.entry); env.log(`${NM(P)} Destruye ${CN(s.entry.id)}.`); return true }
        return false
      }
      case 'destroyOwn': { const it = await pickOne(env, 'Elegí el Personaje propio que se Destruye', P.field.filter(F => F !== s.F).map(F => Object.assign(itemOwn(F), { score: -val(F.id) }))); if (!it) return false; return await destroyOwn(env, it.ref, 'cost') }
      case 'destroyOwnFallen': { const it = await pickOne(env, 'Elegí el Personaje Caído que se Destruye', P.field.filter(F => F.fallen).map(F => Object.assign(itemOwn(F), { score: -val(F.id) }))); if (!it) return false; return await destroyOwn(env, it.ref, 'cost') }
      case 'tapOwnAf': { const x = P.mins.filter(x => !x.tap && B(x.id).mt.includes(cost.af)).sort((a, b) => minVal(P, a) - minVal(P, b))[0]; if (!x) return false; x.tap = true; env.log(`${NM(P)} Agota ${CN(x.id)} para pagar el efecto.`); return true }
    }
    return false
  }
  async function useEffect(env, u) {
    const P = env.P; const e = u.s.e;
    if (!(await payCost(env, e.cost, u.s))) return false;
    markUsed(P, u.key, e.once); env.log(`${NM(P)} usa el efecto de ${CN(u.s.card.id)}.`);
    await runOps(env, e.ops, u.s); return true
  }

  /* ---------- combate ---------- */
  function attackOptions(P, O, F) {
    const st = stats(P, O).get(F.u); const myF = P.field.find(x => x.u === F.u);
    const why = (() => {
      if (P.turn.phase === 'end') return 'El turno ya terminó.';
      if (F.fallen) return 'Un Personaje Caído no puede atacar.';
      if (st.noAttack) return 'Este Personaje no puede atacar.';
      const max = st.twice ? 2 : (st.twiceOnce && usedOk(P, 'twice:' + F.u, 'game') ? 2 : 1);
      if (F.atks >= max) return 'Ya atacó este turno.';
      if (F.t === P.turn.n && !st.rush && !F.stolenRush) return 'Entró este turno: no puede atacar todavía.';
      return null
    })();
    const opp = (O && O.field) || []; const up = opp.filter(f => !f.fallen);
    const targets = [];
    for (const f of opp) if (!f.noAtk) targets.push({ kind: 'pers', f });
    const directOk = st.direct && (!st.directOnce || usedOk(P, st.directOnce.key, st.directOnce.once));
    if (!up.length || directOk) targets.push({ kind: 'life', direct: up.length > 0 });
    if (!up.length && O && O.loc) targets.push({ kind: 'loc', loc: O.loc });
    return { why, targets, st, F: myF }
  }
  function combatNumbers(P, O, F, tg) {
    const st = stats(P, O).get(F.u); let A = st.A, D = 0, notes = [];
    if (tg.kind === 'pers') {
      D = tg.f.D;
      for (const s of sources(P)) {
        const e = s.e; if (e.kind !== 'combat' || e.who !== 'atk') continue; if (s.F !== F) continue;
        if (e.atkModVs && B(tg.f.id).af.includes(e.atkModVs.af)) { A += e.atkModVs.a; notes.push(`${B(s.card.id).n}: +${e.atkModVs.a} de Ataque`) }
        if (e.defMod) { D += e.defMod; notes.push(`${B(s.card.id).n}: ${e.defMod} de Defensa al defensor`) }
      }
      for (const id of [tg.f.id, ...(tg.f.eq || [])]) for (const e of B(id).E) if (e.kind === 'combat' && e.who === 'def') { A += e.attackerMod; notes.push(`${B(id).n}: ${e.attackerMod > 0 ? '+' : ''}${e.attackerMod} de Ataque al atacante`) }
    }
    if (O && O.loc) for (const e of B(O.loc.id).E) if (e.kind === 'combat' && e.who === 'loc') { A += e.attackerMod; notes.push(`${B(O.loc.id).n}: ${e.attackerMod} de Ataque al atacante`) }
    return { A: Math.max(0, A), D: Math.max(0, D), notes, st }
  }
  async function attack(env, F, tg) {
    const P = env.P, O = env.O; const { A, D, notes, st } = combatNumbers(P, O, F, tg);
    const max = st.twice ? 2 : 1; F.atks++; if (F.atks > max && st.twiceOnce) markUsed(P, 'twice:' + F.u, 'game');
    P.turn.phase = 'combat';
    if (tg.kind === 'life' && tg.direct && st.directOnce) markUsed(P, st.directOnce.key, st.directOnce.once);
    env.log(`${NM(P)} ataca con ${CN(F.id)} a ${tg.kind === 'life' ? 'la Vida del rival' : tg.kind === 'loc' ? CN(tg.loc.id) : CN(tg.f.id)}${notes.length ? ` <span class="hint">(${notes.map(esc).join(' · ')})</span>` : ''}.`);
    // efectos al atacar
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'onAttack' || s.src === 'loc') continue; if (s.F !== F) continue;
      if (e.direct && tg.kind !== 'life') continue; if (!condOk(e.cond, P, O, s.F) || !usedOk(P, key(s), e.once)) continue;
      markUsed(P, key(s), e.once); env.log(`Efecto de ${CN(s.card.id)}:`); await runOps(env, e.ops, s)
    }
    if (O && O.loc) for (const e of B(O.loc.id).E) if (e.kind === 'onOppAttack') changeLife(env, -e.n, ` (efecto de ${esc(B(O.loc.id).n)})`);
    if (tg.kind === 'life') { env.req({ act: 'life', n: -A }); return { res: 'life', A } }
    if (tg.kind === 'loc') { env.req({ act: 'destroyLoc', u: tg.loc.u, src: 'combat' }); return { res: 'loc' } }
    // ¿el defensor esquiva?
    const ans = await env.ask({ q: 'attacked', u: tg.f.u, by: F.id });
    if (ans && ans.dodge) { env.log(`${CN(tg.f.id)} esquiva el ataque: el combate no se realiza.`); return { res: 'dodge' } }
    const cur = (env.O.field || []).find(x => x.u === tg.f.u) || tg.f;
    if (cur.fallen) {
      env.req({ act: 'destroy', u: cur.u, src: 'combat', by: { u: F.u, id: F.id } });
      await koTriggers(env, F, cur, 'destroy'); return { res: 'destroy' }
    }
    const defFalls = A >= D, atkFalls = A <= D;
    if (defFalls) { env.req({ act: 'fall', u: cur.u, src: 'combat', by: { u: F.u, id: F.id } }); await koTriggers(env, F, cur, 'fall') }
    if (atkFalls) { if (st.noFallAtk) env.log(`${CN(F.id)} pierde el combate pero no queda Caído.`); else await fallOwn(env, F, 'combat', { u: cur.u, id: cur.id }) }
    return { res: defFalls && atkFalls ? 'both' : defFalls ? 'def' : 'atk', A, D }
  }
  async function koTriggers(env, F, target, on) {
    const P = env.P;
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'onKO') continue;
      if (e.any) { if (e.af && !B(F.id).af.includes(e.af)) continue } else if (s.F !== F) continue;
      if (e.on === 'fall' && on !== 'fall') continue; if (e.on === 'destroy' && on !== 'destroy') continue;
      if (!condOk(e.cond, P, env.O, s.F) || !usedOk(P, key(s), e.once)) continue;
      if (e.optional && !(await env.confirm(`¿Usar el efecto de ${s.card.n}?`, true))) continue;
      markUsed(P, key(s), e.once); env.log(`Efecto de ${CN(s.card.id)}:`); await runOps(env, e.ops, Object.assign({}, s, { target }))
    }
  }

  /* ---------- inicio y final del turno ---------- */
  async function beginTurn(env, opts = {}) {
    const P = env.P; P.turn = { n: opts.n, mins: 0, eq: 0, inv: 0, phase: 'main' };
    let re = 0; for (const F of P.field) { F.atks = 0; F.rush = false; if (F.fallen) { if (F.noRe) { F.noRe = false; continue } F.fallen = false; re++ } }
    P.mins.forEach(x => x.tap = false);
    env.log(`Turno de ${NM(P)}: Reanima ${re} Caído${re === 1 ? '' : 's'} y Recarga sus Minerales.`);
    if (!opts.noDraw) draw(env, 1);
    // efectos de inicio de turno
    const list = sources(P).filter(s => s.e.kind === 'start' || s.e.kind === 'startRepl');
    for (const s of list) {
      const e = s.e; if (e.kind !== 'start') continue;
      if (!condOk(e.cond, P, env.O, s.F)) continue;
      const repl = list.find(x => x.e.kind === 'startRepl' && x.card.id === s.card.id && condOk(x.e.cond, P, env.O, x.F));
      const cancel = s.src === 'eq' && sources(P).some(x => x.e.cancelsStartLoss && x.F === s.F && condOk(x.e.cond, P, env.O, x.F)) && e.ops.every(o => o.op === 'myLife' && o.n < 0);
      if (cancel) continue;
      if (e.optional && !(await env.confirm(`¿Usar el efecto de ${s.card.n}?`, true))) continue;
      env.log(`Efecto de ${CN(s.card.id)} al inicio del turno:`); await runOps(env, repl ? repl.e.ops : e.ops, s)
    }
  }
  async function endTurn(env) {
    const P = env.P;
    for (const s of sources(P)) if (s.e.kind === 'endUpkeep') {
      const it = await pickOne(env, `${s.card.n}: Descartá 1 carta o se Destruye el Objeto`, P.hand.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: -val(c.id) })), true);
      if (it) { P.disc.push(P.hand.splice(P.hand.findIndex(x => x.u === it.u), 1)[0]); env.log(`${NM(P)} Descarta ${CN(it.id)} para mantener ${CN(s.card.id)}.`) }
      else if (s.F) { s.F.eq.splice(s.F.eq.indexOf(s.entry), 1); P.disc.push(s.entry); env.log(`${CN(s.card.id)} se Destruye.`) }
    }
    if (P.hand.length > 6) {
      const n = P.hand.length - 6; const r = await env.pick(`Tenés ${P.hand.length} cartas: descartá ${n}`, P.hand.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: -val(c.id) })), { min: n, max: n, optional: false });
      (r || []).forEach(it => P.disc.push(P.hand.splice(P.hand.findIndex(x => x.u === it.u), 1)[0])); env.log(`${NM(P)} Descarta ${n} carta${n > 1 ? 's' : ''} por tener más de 6 en la mano.`)
    }
    for (const F of P.field) F.tmp = F.tmp.filter(t => t.until > P.turn.n);
    // devolver lo que se tomó «hasta el final del turno»
    for (const F of [...P.field]) if (F.stolen && F.back) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); env.req({ act: 'giveBack', id: F.id, u: F.u, fallen: F.fallen }); env.log(`${CN(F.id)} vuelve con su dueño.`) }
    P.turn.phase = 'end';
    if (P.deckOut && !P.over) { P.over = true; env.lost && env.lost(`${P.name} se quedó sin cartas en el mazo.`) }
  }

  /* ---------- lo que me pide el rival ---------- */
  async function applyReq(env, r) {
    const P = env.P; const F = r.u ? P.field.find(x => x.u === r.u) : null;
    switch (r.act) {
      case 'fall': if (F) await fallOwn(env, F, r.src || 'effect', r.by); break;
      case 'destroy': if (F) { const ok = await destroyOwn(env, F, r.src || 'effect'); if (ok && r.src === 'combat') env.req({ act: 'killedInCombat' }) } break;
      case 'raise': if (F && F.fallen) { F.fallen = false; env.log(`${CN(F.id)} se Reanima.`) } break;
      case 'toHand': if (F) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); if (F.stolen) env.req({ act: 'addHand', id: F.id, u: F.u }); else P.hand.push({ u: F.u, id: F.id }); env.log(`${CN(F.id)} vuelve a la mano de su dueño.`) } break;
      case 'destroyLoc': if (P.loc && P.loc.u === r.u) { env.log(`${CN(P.loc.id)} se Destruye.`); P.disc.push(P.loc); P.loc = null } break;
      case 'destroyMin': { const i = P.mins.findIndex(x => x.u === r.u); if (i >= 0) { const c = P.mins.splice(i, 1)[0]; P.disc.push({ u: c.u, id: c.id }); env.log(`El Mineral ${CN(c.id)} se Destruye.`) } } break;
      case 'tapMin': { const av = P.mins.filter(x => !x.tap).sort((a, b) => minVal(P, b) - minVal(P, a)); const n = Math.min(r.n || 1, av.length); av.slice(0, n).forEach(x => x.tap = true); env.log(`${n} Mineral${n === 1 ? '' : 'es'} de ${NM(P)} queda${n === 1 ? '' : 'n'} Agotado${n === 1 ? '' : 's'}.`) } break;
      case 'life': changeLife(env, r.n, r.n < 0 ? ' (efecto o ataque del rival)' : ''); break;
      case 'discardRandom': { const n = Math.min(r.n || 1, P.hand.length); for (let i = 0; i < n; i++) { const c = P.hand.splice(Math.floor(Math.random() * P.hand.length), 1)[0]; P.disc.push(c); env.log(`${NM(P)} Descarta ${CN(c.id)}.`) } } break;
      case 'draw': draw(env, r.n || 1); break;
      case 'sacrifice': { const up = P.field.filter(x => !x.fallen); const it = await pickOne(env, 'Tenés que Destruir uno de tus Personajes En pie', up.map(x => Object.assign(itemOwn(x), { score: -val(x.id) })), false); if (it) await destroyOwn(env, it.ref, 'effect') } break;
      case 'mod': if (F) { F.tmp.push({ a: r.a || 0, d: r.d || 0, until: r.perm ? 1e9 : (r.until || P.turn.n + 1) }); env.log(`${CN(F.id)} recibe ${r.a ? (r.a > 0 ? '+' : '') + r.a + ' de Ataque' : ''}${r.a && r.d ? ' y ' : ''}${r.d ? (r.d > 0 ? '+' : '') + r.d + ' de Defensa' : ''}${r.perm ? '' : ' hasta el final del turno'}.`) } break;
      case 'steal': if (F) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); env.req({ act: 'gift', id: F.id, u: F.u, fallen: F.fallen, back: !!r.back }); env.log(`${NM(P)} pierde el control de ${CN(F.id)}.`) } break;
      case 'gift': { const G = placeField(P, { u: r.u, id: r.id }, { fallen: !!r.fallen, stolen: true, back: !!r.back, t: P.turn.n }); if (r.back) G.stolenRush = true; env.log(`${NM(P)} toma el control de ${CN(r.id)}${r.back ? ' hasta el final del turno' : ''}.`) } break;
      case 'giveBack': if (P.field.length < 5) { placeField(P, { u: r.u, id: r.id }, { fallen: !!r.fallen }); env.log(`${CN(r.id)} vuelve al Campo de batalla de ${NM(P)}.`) } else P.disc.push({ u: r.u, id: r.id }); break;
      case 'addDisc': P.disc.push({ u: r.u, id: r.id }); break;
      case 'addHand': P.hand.push({ u: r.u, id: r.id }); break;
      case 'oppFell': for (const s of sources(P)) if (s.e.kind === 'onOppFall' && usedOk(P, key(s), s.e.once)) { markUsed(P, key(s), s.e.once); env.log(`Efecto de ${CN(s.card.id)}:`); env.req({ act: 'life', n: -s.e.n }) } break;
      case 'killedInCombat': break;
    }
  }
  async function answer(env, q) {
    if (q.q === 'attacked') {
      const P = env.P; const F = P.field.find(x => x.u === q.u); if (!F) return { dodge: true };
      for (const s of sources(P)) {
        if (s.e.kind !== 'dodge' || s.F !== F || !usedOk(P, key(s), s.e.once)) continue;
        if (await env.confirm(`${B(q.by).n} ataca a ${B(F.id).n}. ¿Usar ${s.card.n} para esquivar el ataque?`, true)) { markUsed(P, key(s), s.e.once); env.log(`Efecto de ${CN(s.card.id)}: esquiva el ataque.`); return { dodge: true } }
      }
      return { dodge: false }
    }
    return {}
  }

  return { newPlayer, stats, pub, sources, condOk, minVal, mineralLimit, canMineral, costOf, bestPay, payInfo, canInvoke, canEquip, draw, changeLife, destroyOwn, fallOwn, runOps, onInvoked, toMineral, invoke, equip, usable, useEffect, attackOptions, combatNumbers, attack, beginTurn, endTurn, applyReq, answer, placeField, placeLoc, val, key, usedOk, markUsed, shuffle }
})();
if (typeof module !== 'undefined') module.exports = XR;
