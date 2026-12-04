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

  const hasSeal = F => F.eq.some(o => B(o.id).E.some(e => e.kind === 'seal'));
  const isImmune = F => B(F.id).E.some(e => e.immune);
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
      case 'eqOther': return P.field.some(x => x !== F && x.eq.some(o => inName(o.id, cond.names)));
      case 'handMax': return P.hand.length <= cond.n;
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
      if (F.res) for (const e of c.E) { if (e.kind === 'resStat' && (!e.fresh || F.t === P.turn.n)) { s.A += e.b.a; s.D += e.b.d } if (e.kind === 'resRule' && e.rule === 'rush' && F.t === P.turn.n) s.rush = true }
      if (F.prot != null && F.prot >= P.turn.n) s.noDestroy = true;
      if (F.shield != null && F.shield >= P.turn.n) s.noAtk = true;
      for (const o of F.eq) if (o.bonus) s.A += o.bonus;
    }
    const apply = (list, b) => list.forEach(F => { const s = st.get(F.u); if (s) { s.A += b.a || 0; s.D += b.d || 0 } });
    const handle = (s, Pown, isOpp) => {
      const e = s.e; if (!condOk(e.cond, Pown, isOpp ? null : O, s.F)) return;
      if (e.kind === 'stat') {
        if (isOpp && e.tgt.t !== 'all') return;
        let list = isOpp ? P.field : targetsOf(e.tgt, s, P);
        if (e.tgt.t === 'self' && s.src === 'eq') list = [];
        if (e.fresh) list = list.filter(F => F.t === P.turn.n);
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
    if (O && O.srcEq) for (const id of O.srcEq) for (const e of B(id).E) if (e.kind === 'oppStat') apply(P.field.filter(F => F.eq.some(o => inName(o.id, e.names)) && !isImmune(F)), e.b);
    for (const F of P.field) { const x = st.get(F.u); if (F.setA && F.setA.until >= P.turn.n) x.A = F.setA.v; if (F.swap === P.turn.n) { const t = x.A; x.A = x.D; x.D = t } }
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
      field: P.field.map(F => { const s = st.get(F.u); return { u: F.u, id: F.id, fallen: F.fallen, eq: F.eq.map(o => o.id), eqU: F.eq.map(o => ({ id: o.id, u: o.u })), A: s.A, D: s.D, noAtk: s.noAtk, stolen: !!F.stolen } }),
      mins: P.mins.map(x => ({ u: x.u, id: x.id, tap: x.tap })), loc: P.loc ? { u: P.loc.u, id: P.loc.id } : null,
      avail: sum(P.mins.filter(x => !x.tap).map(x => minVal(P, x))), turnN: P.turn.n, phase: P.turn.phase,
      srcIds: [...(P.loc ? [P.loc.id] : []), ...P.field.map(F => F.id)], srcEq: P.field.flatMap(F => F.eq.map(o => o.id)), immune: P.field.filter(isImmune).map(F => F.u)
    }, extra || {})
  }

  /* ---------- Minerales y costes ---------- */
  function minVal(P, x) {
    let v = B(x.id).m || 0;
    for (const s of sources(P)) if (s.e.kind === 'minBonus' && (!s.e.cond || condOk(s.e.cond, P, null, null)) && B(x.id).mt.includes(s.e.af)) v += s.e.n;
    for (const e of B(x.id).E) if (e.kind === 'minSelf' && condOk(e.cond, P, null, null)) v += e.n;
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
    let tot = 0, res = false, wildUsed = null; const colors = new Set();
    for (const x of sel) {
      tot += minVal(P, x);
      if (card.af.length && B(x.id).mt.some(c => card.af.includes(c))) { res = true; B(x.id).mt.forEach(c => card.af.includes(c) && colors.add(c)) }
      const w = B(x.id).E.find(e => e.kind === 'wildMin'); if (w && usedOk(P, 'wild:' + x.u, 'turn')) { tot += w.n; if (card.af.length) { res = true; card.af.forEach(c => colors.add(c)) } wildUsed = x.u }
      const mp = B(x.id).E.find(e => e.kind === 'minPay' && e.bonus); if (mp && usedOk(P, 'mp:' + x.u, 'turn') && (!mp.af || (card.t === 'P' && card.af.includes(mp.af)))) tot += mp.bonus;
    }
    return { tot, res, wildUsed, colors: [...colors] }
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
  function canEquip(P, obj, F, myTurn, free) {
    if (!free) { if (!myTurn) return 'No es tu turno.'; if (P.turn.phase !== 'main') return 'Solo se Equipa en la fase de Minerales e Invocación.';
    if (P.turn.eq >= 1) return 'Ya Equipaste un Objeto este turno.' }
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
  async function destroyOwn(env, F, src = 'effect', opts = {}) {
    const P = env.P; if (!P.field.includes(F)) return false; const st = stats(P, env.O).get(F.u);
    if (st.noDestroy) { env.log(`${CN(F.id)} no puede ser Destruido.`); return false }
    if (src === 'effect' && st.noFx) { env.log(`${CN(F.id)} no puede ser Destruido por efectos de cartas.`); return false }
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'repl') continue;
      const applies = e.self ? s.F === F : e.names ? inName(F.id, e.names) : !!e.any; if (!applies) continue;
      if (e.combatOnly && src !== 'combat') continue;
      if (e.notByEq && (opts.byEq || []).some(id => XE.nameIs(B(id).n, e.notByEq))) continue;
      if (!usedOk(P, key(s), e.once)) continue;
      if (e.repl === 'hand') {
        if (opts.seal || F.stolen) continue;
        if (e.optional && !(await env.confirm(`${B(F.id).n} va a ser Destruido. ¿Usar ${s.card.n} para devolverlo a tu mano?`, true))) continue;
        markUsed(P, key(s), e.once); P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); P.hand.push({ u: F.u, id: F.id });
        env.log(`${CN(F.id)} iba a ser Destruido: vuelve a la mano de ${NM(P)}${s.card.id !== F.id ? ` (${CN(s.card.id)})` : ''}.`); return false
      }
      if (e.repl === 'fall') {
        if (e.any && F.fallen) continue;
        if (!(await env.confirm(`${B(F.id).n} va a ser Destruido. ¿Usar ${s.card.n} para que quede Caído en su lugar?`, true))) continue;
        markUsed(P, key(s), e.once); if (!F.fallen) await fallOwn(env, F, 'effect');
        env.log(`${CN(s.card.id)}: ${CN(F.id)} queda Caído en lugar de ser Destruido.`); return false
      }
    }
    const hadHoja = F.eq.some(o => inName(o.id, ['Hoja sagrada']));
    P.field.splice(P.field.indexOf(F), 1); toDisc(P, F);
    const dEntry = P.disc.find(c => c.u === F.u); if (dEntry && opts.seal) dEntry.sealed = true;
    if (F.stolen) env.req({ act: 'addDisc', id: F.id, u: F.u, seal: !!opts.seal });
    env.log(`${CN(F.id)} se Destruye${opts.seal ? ' (no podrá volver: descanso eterno)' : ''}.`);
    // WolfJak: si tenía la Hoja sagrada, vuelve al inicio del siguiente turno
    if (inName(F.id, ['WolfJak']) && hadHoja && !F.stolen && usedOk(P, 'wolfrev', 'game') && !opts.seal) { markUsed(P, 'wolfrev', 'game'); (P.revive = P.revive || []).push(F.u); env.log(`${CN(F.id)} tenía la Hoja sagrada: podrá volver al inicio del próximo turno.`) }
    // efectos propios al ser Destruido (Caronte)
    for (const e of B(F.id).E) if (e.kind === 'onSelfDestroyed') { if (e.optional && !(await env.confirm(`¿Usar el efecto de ${B(F.id).n}?`, true))) continue; env.log(`Efecto de ${CN(F.id)}:`); await runOps(env, e.ops, { e, card: B(F.id), F: null, src: 'disc', entry: dEntry }) }
    for (const s of sources(P)) if (s.e.kind === 'onOwnDestroyed' && usedOk(P, key(s), s.e.once)) { markUsed(P, key(s), s.e.once); env.log(`Efecto de ${CN(s.card.id)}:`); await runOps(env, s.e.ops, s) }
    // Laguna de Brea: Descartar 1 para devolverlo a la mano
    for (const s of sources(P)) if (s.e.kind === 'saveDestroyed' && usedOk(P, key(s), s.e.once) && dEntry && !dEntry.sealed && P.hand.length) {
      if (!(await env.confirm(`¿Usar ${s.card.n}: Descartar 1 carta para devolver ${B(F.id).n} a tu mano?`, true))) continue;
      const it = await pickOne(env, 'Descartá 1 carta', P.hand.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: -val(c.id) })), true); if (!it) continue;
      markUsed(P, key(s), s.e.once); P.disc.push(P.hand.splice(P.hand.findIndex(x => x.u === it.u), 1)[0]); P.disc.splice(P.disc.indexOf(dEntry), 1); P.hand.push({ u: dEntry.u, id: dEntry.id });
      env.log(`${CN(s.card.id)}: ${NM(P)} Descarta ${CN(it.id)} y ${CN(F.id)} vuelve a su mano.`)
    }
    return true
  }
  async function fallOwn(env, F, src = 'effect', by = null) {
    const P = env.P; if (!P.field.includes(F) || F.fallen) return;
    // Nobi: volver a la mano en lugar de quedar Caído
    if (src === 'combat') for (const e of B(F.id).E) if (/va a quedar Ca[ií]do en combate, puedes devolverlo a tu mano/i.test(e.text)) {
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
          else if (mods.freeLoc && B(c.id).t === 'U' && await env.confirm(`¿Poner en juego ${B(c.id).n} sin coste?`, true)) { placeLoc(env, c); env.log(`${NM(P)} Busca ${CN(c.id)} y la pone en juego sin coste (Resonancia).`) }
          else if (mods.equipFound && B(c.id).t === 'O' && self && P.field.includes(self) && !canEquip(P, c, self, true, true) && await env.confirm(`¿Equipar ${B(c.id).n} a ${B(self.id).n} sin que cuente como tu Objeto del turno?`, true)) { self.eq.push({ u: c.u, id: c.id }); env.log(`${NM(P)} Busca ${CN(c.id)} y lo Equipa a ${CN(self.id)} (Resonancia).`) }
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
          if (o.maxPaid) o.max = (s && s.paidCost) || 0;
          const items = oppField(env).filter(f => (o.fallen == null || !!f.fallen === o.fallen) && (o.max == null || (B(f.id).c || 0) <= o.max || (o.anyName && XE.nameIs(B(f.id).n, o.anyName)))).map(itemOpp);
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
          for (const z of o.from) for (const c of zones[z]) { const k = B(c.id); if (c.sealed) continue; if (k.t !== 'P' && !(o.spec.name && k.t === 'U')) continue; if (o.spec.name && !XE.nameIs(k.n, o.spec.name)) continue; if (o.spec.af && !k.af.includes(o.spec.af)) continue; if (o.spec.cl && k.cl !== o.spec.cl) continue; if (o.spec.max && (k.c || 0) > o.spec.max) continue; if (o.op === 'payInvoke' && !bestPay(P, k, costOf(P, env.O, k, false))) continue; items.push({ id: c.id, u: c.u, label: `${k.n} (${z === 'hand' ? 'mano' : z === 'deck' ? 'mazo' : 'descartes'})`, score: val(c.id), z }) }
          if (P.field.length >= 5) { env.note && env.note('El Campo de batalla está lleno.'); break }
          const it = await pickOne(env, o.op === 'payInvoke' ? 'Invocar pagando su coste' : 'Invocar sin coste', items); if (!it) break;
          const arr = zones[it.z]; const c = arr.splice(arr.findIndex(x => x.u === it.u), 1)[0]; if (it.z === 'deck') shuffle(P.deck);
          if (o.op === 'payInvoke') { const k = B(c.id); const pay = bestPay(P, k, costOf(P, env.O, k, false)); pay.sel.forEach(x => x.tap = true); await minPaid(env, pay.sel, k) }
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
          const it = await pickOne(env, 'Elegí un Personaje propio', P.field.filter(F => !F.fallen && (!o.af || B(F.id).af.includes(o.af)) && (!o.max || (B(F.id).c || 0) <= o.max)).map(itemOwn)); if (!it) break;
          it.ref.tmp.push({ a: o.b.a, d: o.b.d, until: P.turn.n }); env.log(`${CN(it.id)} gana ${o.b.a ? '+' + o.b.a + ' de Ataque' : ''}${o.b.a && o.b.d ? ' y ' : ''}${o.b.d ? '+' + o.b.d + ' de Defensa' : ''} hasta el final del turno.`); break
        }
        case 'grantRush': {
          const it = await pickOne(env, 'Elegí el Personaje que puede atacar este turno', P.field.filter(F => F.t === P.turn.n && !F.fallen && (!o.max || (B(F.id).c || 0) <= o.max) && (!o.af || B(F.id).af.includes(o.af))).map(itemOwn));
          if (it) { it.ref.rush = true; env.log(`${CN(it.id)} puede atacar este turno.`) } break
        }
        case 'rushSelf': if (self) { self.rush = true } break;
        case 'discardSelf': {
          if (!P.hand.length) break;
          const r = await env.pick(`Descartá ${o.n} carta${o.n > 1 ? 's' : ''}`, P.hand.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: -val(c.id) })), { min: Math.min(o.n, P.hand.length), max: o.n, optional: false });
          for (const it of (r || P.hand.slice(0, o.n))) { const i = P.hand.findIndex(x => x.u === it.u); if (i >= 0) P.disc.push(P.hand.splice(i, 1)[0]); env.log(`${NM(P)} Descarta ${CN(it.id)}.`) }
          break
        }
        case 'oppSacrifice': env.req({ act: 'sacrifice' }); break;
        case 'destroyTarget': if (s && s.target) env.req({ act: 'destroy', u: s.target.u, src: 'effect', seal: !!(self && hasSeal(self)) }); break;
        case 'handReset': {
          const n = P.hand.length; P.deck.push(...P.hand); P.hand = []; shuffle(P.deck);
          const it = await pickOne(env, 'Elegí la carta que sacás de tu mazo', P.deck.map(c => ({ id: c.id, u: c.u, label: B(c.id).n, score: val(c.id) })), false);
          if (it) P.hand.push(P.deck.splice(P.deck.findIndex(x => x.u === it.u), 1)[0]); shuffle(P.deck);
          env.log(`${NM(P)} devuelve ${n} carta${n === 1 ? '' : 's'} al mazo y saca una a su elección.`); break
        }
        case 'shield': {
          const it = await pickOne(env, 'Elegí el Personaje que no podrá ser atacado', P.field.filter(F => !o.max || (B(F.id).c || 0) <= o.max).map(itemOwn)); if (!it) break;
          it.ref.shield = P.turn.n; env.log(`${CN(it.id)} no puede ser atacado hasta el final del turno de tu oponente.`); break
        }
        case 'shieldOthers': { const l = P.field.filter(F => F !== self); l.forEach(F => F.shield = P.turn.n); env.log(`Los otros Personajes de ${NM(P)} no pueden ser atacados hasta el final del siguiente turno del rival.`); break }
        case 'protectSelf': if (self) { self.prot = P.turn.n; env.log(`${CN(self.id)} no puede ser Destruido hasta el final del siguiente turno del rival.`) } break;
        case 'protectAf': { const l = P.field.filter(F => B(F.id).af.includes(o.af)); l.forEach(F => F.prot = P.turn.n); env.log(`Los Personajes de afinidad ${o.af.toLowerCase()} de ${NM(P)} no pueden ser Destruidos hasta el final del siguiente turno del rival.`); break }
        case 'steal': {
          if (P.field.length >= 5) { env.note && env.note('Tu Campo de batalla está lleno.'); break }
          let max = o.max; if (o.resMax && self && self.res) max = o.resMax; if (o.locMax && P.loc && inName(P.loc.id, o.locMax.names)) max = o.locMax.max;
          const imm = new Set((env.O && env.O.immune) || []);
          const items = oppField(env).filter(f => !imm.has(f.u) && !f.stolen && (!o.cl || B(f.id).cl === o.cl) && (!max || (B(f.id).c || 0) <= max) && (!o.fallen || f.fallen) && (!o.up || !f.fallen)).map(itemOpp);
          const it = await pickOne(env, `Tomar el control de un Personaje rival${o.back ? ' hasta el final del turno' : ''}`, items); if (!it) break;
          env.req({ act: 'steal', u: it.u, back: !!o.back, rush: !!o.rush }); break
        }
        case 'reviveSelf': {
          const e0 = s && s.entry; if (!e0 || !P.disc.includes(e0) || e0.sealed) break; if (P.field.length >= 5) { env.note && env.note('Tu Campo de batalla está lleno.'); break }
          const k = B(e0.id); if (o.pay) { const pay = bestPay(P, k, costOf(P, env.O, k, false)); if (!pay) { env.note && env.note('No te alcanza el Mineral.'); break } pay.sel.forEach(x => x.tap = true); await minPaid(env, pay.sel, k) }
          P.disc.splice(P.disc.indexOf(e0), 1); const F = placeField(P, e0); env.log(`${NM(P)} Invoca ${CN(e0.id)} desde sus descartes${o.pay ? ' pagando su coste' : ' sin coste'}.`); await onInvoked(env, F, false); break
        }
        case 'targetToMins': if (s && s.target) env.req({ act: 'giveToMins', u: s.target.u }); break;
        case 'oppDiscToMins': {
          const items = ((env.O && env.O.disc) || []).filter(id => B(id).t === 'P' && (!o.cl || B(id).cl === o.cl)).map((id, i) => ({ id, u: 'd' + i, label: B(id).n, score: val(id) }));
          const it = await pickOne(env, 'Elegí un Personaje de los descartes rivales para tu Zona de minerales', items); if (it) env.req({ act: 'giveDiscToMins', id: it.id }); break
        }
        case 'copyAtk': {
          if (!self) break; const st = stats(P, env.O);
          const items = P.field.filter(F => F !== self && !F.fallen).map(F => Object.assign(itemOwn(F), { label: `${B(F.id).n} (Ataque ${st.get(F.u).A})`, A: st.get(F.u).A, score: st.get(F.u).A }))
            .concat(oppField(env).filter(f => !f.fallen).map(f => Object.assign(itemOpp(f), { label: `${B(f.id).n} (Ataque ${f.A})`, A: f.A, score: f.A })));
          const it = await pickOne(env, `¿El Ataque de quién copia ${B(self.id).n}?`, items); if (!it) break;
          self.setA = { v: it.A, until: P.turn.n + 2 }; env.log(`${CN(self.id)} cambia de forma: su Ataque pasa a ser ${it.A} hasta el final de su siguiente turno.`); break
        }
        case 'swap': {
          const it = await pickOne(env, 'Elegí el Personaje que intercambia Ataque y Defensa', P.field.filter(F => !F.fallen).map(itemOwn)); if (!it) break;
          it.ref.swap = P.turn.n; env.log(`${CN(it.id)} intercambia su Ataque y su Defensa hasta el final del turno.`); break
        }
        case 'extraAttack': if (self) { self.atks = Math.max(0, self.atks - 1); env.log(`${CN(self.id)} puede atacar otra vez este turno.`) } break;
        case 'bounceTarget': if (s && s.target) env.req({ act: 'toHand', u: s.target.u }); break;
        case 'noReTarget': if (s && s.target) env.req({ act: 'noRe', u: s.target.u }); break;
        case 'markBonus': {
          const o2 = s && s.entry; const F = self; if (!o2 || !F) break; o2.bonus = (o2.bonus || 0) + 2;
          env.log(`${CN(o2.id)}: ${CN(F.id)} gana +2 de Ataque (bono total +${o2.bonus}).`);
          if (o2.bonus >= 8) { env.log(`El bono de ${CN(o2.id)} llegó a +8: ${CN(F.id)} se Destruye.`); await destroyOwn(env, F, 'effect') }
          break
        }
        case 'stealEquip': {
          const items = oppField(env).flatMap(f => (f.eqU || []).map(x => ({ id: x.id, u: x.u, holder: f.u, label: `${B(x.id).n} (de ${B(f.id).n})`, score: val(x.id) })));
          const it = await pickOne(env, 'Elegí el Objeto rival que tomás', items); if (!it) break;
          let to = self; if (o.to === 'pick') { const t = await pickOne(env, `¿A quién le Equipás ${B(it.id).n}?`, P.field.filter(F => !F.fallen).map(itemOwn)); to = t && t.ref }
          if (!to) break; env.req({ act: 'takeEquip', holder: it.holder, eqU: it.u, to: to.u }); break
        }
        case 'kennAxis': {
          if (!self) break;
          const it = await pickOne(env, 'Activá un Eje de Kenn', [{ label: 'Fuerza: +4 de Ataque', k: 'f', score: 3 }, { label: 'Gravedad: +4 de Defensa', k: 'g', score: 2 }, { label: 'Movimiento: puede atacar una vez más este turno', k: 'm', score: self.atks > 0 ? 4 : 0 }, { label: 'Realidad: Recarga 1 Mineral', k: 'r', score: 1 }], false);
          const k = it ? it.k : 'f';
          if (k === 'f') { self.tmp.push({ a: 4, d: 0, until: P.turn.n }); env.log(`${CN(self.id)} activa el Eje de la Fuerza: +4 de Ataque.`) }
          if (k === 'g') { self.tmp.push({ a: 0, d: 4, until: P.turn.n }); env.log(`${CN(self.id)} activa el Eje de la Gravedad: +4 de Defensa.`) }
          if (k === 'm') { self.atks = Math.max(0, self.atks - 1); env.log(`${CN(self.id)} activa el Eje del Movimiento: puede atacar una vez más este turno.`) }
          if (k === 'r') { await runOps(env, [{ op: 'recharge', n: 1 }], s); env.log(`${CN(self.id)} activa el Eje de la Realidad.`) }
          break
        }
        case 'fallAttacker': if (s && s.by) env.req({ act: 'fall', u: s.by.u, src: 'effect' }); break;
      }
    }
  }
  function placeLoc(env, c) { const P = env.P; if (P.loc) { env.log(`${CN(P.loc.id)} se Destruye: entra una Ubicación nueva.`); P.disc.push(P.loc) } P.loc = { u: c.u, id: c.id } }

  // al Invocar: efectos «Al Invocar» y los de Resonancia
  async function onInvoked(env, F, res, colors = []) {
    const card = B(F.id); F.res = !!res;
    const mods = {}; if (res) for (const e of card.E) if (e.kind === 'resMod') Object.assign(mods, e.mod);
    if (res && card.E.some(e => e.kind === 'resIthar')) {
      if (colors.includes('Blanco')) { env.log(`${CN(F.id)} resuena con energía blanca: protege a su pueblo.`); changeLife(env, 6) }
      if (colors.includes('Negro')) { mods.max = 18; env.log(`${CN(F.id)} resuena con energía negra: su efecto al Invocar alcanza coste 18 o menos.`) }
    }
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
    await minPaid(env, sel, k);
    P.hand.splice(P.hand.indexOf(c), 1);
    if (k.t === 'U') { placeLoc(env, c); env.log(`${NM(P)} juega la Ubicación ${CN(c.id)} pagando ${info.tot} de Mineral.`); return true }
    const F = placeField(P, c); P.turn.inv++;
    env.log(`${NM(P)} Invoca ${CN(c.id)} pagando ${info.tot} de Mineral${cost !== (k.c || 0) ? ` (coste ${cost})` : ''}${info.res && k.af.length ? ' · <span class="res">resuena</span>' : ''}.`);
    env.sync(); await onInvoked(env, F, info.res && k.af.length > 0, info.colors); return true
  }
  // efectos de la Zona de minerales que se disparan al Agotar una carta para pagar
  async function minPaid(env, sel, card) {
    const P = env.P;
    for (const x of sel) for (const e of B(x.id).E) {
      if (e.kind !== 'minPay' || !usedOk(P, 'mp:' + x.u, 'turn')) continue;
      if (e.af && !(card.t === 'P' && card.af.includes(e.af))) continue;
      if (e.cond && !condOk(e.cond, P, env.O, null)) continue;
      markUsed(P, 'mp:' + x.u, 'turn');
      if (e.bonus) { env.log(`${CN(x.id)} aporta +${e.bonus} de Mineral (Zona de minerales).`); continue }
      env.log(`Efecto de ${CN(x.id)} (Zona de minerales):`); await runOps(env, e.ops, { e, card: B(x.id), F: null, src: 'mins', entry: x })
    }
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
        const tg = hasTargets(P, O, e.ops, s);
        const ok = myTurn && condOk(e.cond, P, O, s.F) && usedOk(P, k, e.once) && costPayable(P, e.cost, s) && tg;
        out.push({ s, key: k, auto: true, ok, why: !myTurn ? 'Solo en tu turno.' : !usedOk(P, k, e.once) ? (e.once === 'game' ? 'Ya lo usaste en esta partida.' : 'Ya lo usaste este turno.') : !condOk(e.cond, P, O, s.F) ? 'No se cumple la condición.' : !costPayable(P, e.cost, s) ? 'No podés pagar su coste.' : !tg ? 'No hay objetivos válidos.' : '' })
      } else if (e.kind === 'manual' && !e.note) {
        const once = /Una vez por partida/i.test(e.text) ? 'game' : /Una vez por turno/i.test(e.text) ? 'turn' : null;
        const ownTurnOnly = e.act; const ok = (!ownTurnOnly || myTurn) && usedOk(P, k, once);
        out.push({ s, key: k, auto: false, once, ok, why: !ok ? (ownTurnOnly && !myTurn ? 'Solo en tu turno.' : 'Ya lo usaste.') : '' })
      } else if (e.kind === 'manual' && e.note && e.trig !== undefined) {
        out.push({ s, key: k, auto: false, once: null, ok: true, why: '' })
      }
    };
    for (const s of sources(P)) if (s.src !== 'mins' || (s.e.kind === 'act' && s.e.cost && s.e.cost.c === 'tapThis')) add(s);
    return out
  }
  function hasTargets(P, O, ops, s) {
    const of = (O && O.field) || [];
    return ops.every(o => {
      switch (o.op) {
        case 'fallOpp': return of.some(f => !f.fallen && (!o.max || (B(f.id).c || 0) <= o.max));
        case 'destroyOpp': return o.maxPaid ? of.length > 0 : of.some(f => (o.fallen == null || !!f.fallen === o.fallen) && (o.max == null || (B(f.id).c || 0) <= o.max || (o.anyName && XE.nameIs(B(f.id).n, o.anyName))));
        case 'steal': return P.field.length < 5 && of.some(f => !f.stolen && !((O && O.immune) || []).includes(f.u) && (!o.cl || B(f.id).cl === o.cl) && (!o.fallen || f.fallen) && (!o.up || !f.fallen));
        case 'stealEquip': return of.some(f => (f.eqU || []).length);
        case 'bounce': return of.some(f => (B(f.id).c || 0) <= o.max && (!o.up || !f.fallen) && (o.who !== 'fallen' || f.fallen)) || (o.who === 'fallen' && P.field.some(F => F.fallen));
        case 'reanimate': return P.field.some(F => F.fallen && (!o.names || inName(F.id, o.names)));
        case 'recharge': return P.mins.some(x => x.tap);
        case 'destroyOppLoc': return !!(O && O.loc);
        case 'tempOwn': return P.field.some(F => !F.fallen && (!o.af || B(F.id).af.includes(o.af)) && (!o.max || (B(F.id).c || 0) <= o.max));
        case 'discardSelf': return true;
        case 'shield': case 'swap': return P.field.length > 0;
        case 'freeInvoke': case 'payInvoke': return P.field.length < 5;
        default: return true
      }
    })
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
      case 'tapThis': return !!(s && s.entry && !s.entry.tap);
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
        if (s.src === 'eq') {
          const F = s.F; F.eq.splice(F.eq.indexOf(s.entry), 1);
          if (inName(s.entry.id, ['Máquina del tiempo']) && inName(F.id, ['Paradox']) && await env.confirm('Paradox tiene la Máquina del tiempo: ¿devolverla a tu mano en lugar de Destruirla?', true)) { P.hand.push({ u: s.entry.u, id: s.entry.id }); env.log(`${CN(s.entry.id)} vuelve a la mano de ${NM(P)} en lugar de Destruirse.`); return true }
          P.disc.push(s.entry); env.log(`${NM(P)} Destruye ${CN(s.entry.id)}.`); return true
        }
        return false
      }
      case 'destroyOwn': { const it = await pickOne(env, 'Elegí el Personaje propio que se Destruye', P.field.filter(F => F !== s.F).map(F => Object.assign(itemOwn(F), { score: -val(F.id) }))); if (!it) return false; s.paidCost = B(it.id).c || 0; return await destroyOwn(env, it.ref, 'cost') }
      case 'destroyOwnFallen': { const it = await pickOne(env, 'Elegí el Personaje Caído que se Destruye', P.field.filter(F => F.fallen).map(F => Object.assign(itemOwn(F), { score: -val(F.id) }))); if (!it) return false; return await destroyOwn(env, it.ref, 'cost') }
      case 'tapThis': { if (!s.entry || s.entry.tap) return false; s.entry.tap = true; env.log(`${NM(P)} Agota ${CN(s.entry.id)} en su Zona de minerales.`); return true }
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
      // regla 0.5: se puede atacar el turno en que se Invoca, salvo en el primer turno de cada jugador
      if (P.turn.n <= 2 && !st.rush && !F.stolenRush) return 'En tu primer turno de la partida no se puede atacar.';
      if (F.stolen && F.t === P.turn.n && !st.rush && !F.stolenRush) return 'Lo controlás desde este turno: no puede atacar todavía.';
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
    let cur = (env.O.field || []).find(x => x.u === tg.f.u) || tg.f; let A2 = A, D2 = D;
    if (ans && ans.redirect) { const nf = (env.O.field || []).find(x => x.u === ans.redirect); if (nf) { cur = nf; const cn = combatNumbers(P, env.O, F, { kind: 'pers', f: nf }); A2 = cn.A; D2 = cn.D; env.log(`El ataque se desvía hacia ${CN(nf.id)} (Ataque ${A2} contra Defensa ${D2}).`) } }
    const by = { u: F.u, id: F.id }, byEq = F.eq.map(o => o.id), seal = hasSeal(F);
    if (cur.fallen) {
      env.req({ act: 'destroy', u: cur.u, src: 'combat', by, byEq, seal });
      await koTriggers(env, F, cur, 'destroy'); return { res: 'destroy' }
    }
    const defFalls = A2 >= D2, atkFalls = A2 <= D2;
    if (defFalls) { env.req({ act: 'fall', u: cur.u, src: 'combat', by, byEq }); await koTriggers(env, F, cur, 'fall') }
    if (atkFalls) { if (stats(P, env.O).get(F.u)?.noFallAtk) env.log(`${CN(F.id)} pierde el combate pero no queda Caído.`); else await fallOwn(env, F, 'combat', { u: cur.u, id: cur.id }) }
    return { res: defFalls && atkFalls ? 'both' : defFalls ? 'def' : 'atk', A: A2, D: D2 }
  }
  async function koTriggers(env, F, target, on) {
    const P = env.P;
    for (const s of sources(P)) {
      const e = s.e; if (e.kind !== 'onKO') continue;
      if (e.any) { if (e.af && !B(F.id).af.includes(e.af)) continue } else if (s.F !== F) continue;
      if (e.on === 'fall' && on !== 'fall') continue; if (e.on === 'destroy' && on !== 'destroy') continue; if (e.cl && B(target.id).cl !== e.cl) continue;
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
      if (!condOk(e.cond, P, env.O, s.F) || !usedOk(P, key(s), e.once)) continue;
      if (s.src === 'disc' && (s.entry.sealed || P.field.length >= 5)) continue;
      const repl = list.find(x => x.e.kind === 'startRepl' && x.card.id === s.card.id && condOk(x.e.cond, P, env.O, x.F));
      const cancel = s.src === 'eq' && sources(P).some(x => x.e.cancelsStartLoss && x.F === s.F && condOk(x.e.cond, P, env.O, x.F)) && e.ops.every(o => o.op === 'myLife' && o.n < 0);
      if (cancel) continue;
      if (e.optional && !(await env.confirm(`¿Usar el efecto de ${s.card.n}?`, true))) continue;
      markUsed(P, key(s), e.once); env.log(`Efecto de ${CN(s.card.id)} al inicio del turno:`); await runOps(env, repl ? repl.e.ops : e.ops, s)
    }
    for (const u of (P.revive || []).splice(0)) {
      const c = P.disc.find(x => x.u === u); if (!c || c.sealed || P.field.length >= 5) continue;
      if (!(await env.confirm(`¿Invocar sin coste a ${B(c.id).n} desde tus descartes (Hoja sagrada)?`, true))) continue;
      P.disc.splice(P.disc.indexOf(c), 1); const F = placeField(P, c); env.log(`${CN(c.id)} vuelve desde los descartes sin coste.`); await onInvoked(env, F, false)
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
      case 'destroy': if (F) { const ok = await destroyOwn(env, F, r.src || 'effect', { seal: r.seal, byEq: r.byEq }); if (ok && r.src === 'combat') env.req({ act: 'killedInCombat' }) } break;
      case 'noRe': if (F) { F.noRe = true; env.log(`${CN(F.id)} no se Reanimará en el próximo inicio de turno.`) } break;
      case 'giveToMins': { let c = null; if (F) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); c = F } else { const i = P.disc.findIndex(x => x.u === r.u); if (i >= 0) c = P.disc.splice(i, 1)[0] } if (c) { env.req({ act: 'addMin', id: c.id, u: c.u }); env.log(`${CN(c.id)} pasa a la Zona de minerales del rival.`) } } break;
      case 'giveDiscToMins': { const i = P.disc.findIndex(x => x.id === r.id); if (i >= 0) { const c = P.disc.splice(i, 1)[0]; env.req({ act: 'addMin', id: c.id, u: c.u }); env.log(`${CN(c.id)} pasa de los descartes de ${NM(P)} a la Zona de minerales del rival.`) } } break;
      case 'addMin': P.mins.push({ u: r.u, id: r.id, tap: false }); env.log(`${NM(P)} pone ${CN(r.id)} en su Zona de minerales.`); break;
      case 'takeEquip': { const H = P.field.find(x => x.u === r.holder); const o = H && H.eq.find(x => x.u === r.eqU); if (o) { H.eq.splice(H.eq.indexOf(o), 1); env.req({ act: 'addEquip', id: o.id, u: o.u, to: r.to }); env.log(`${NM(P)} pierde ${CN(o.id)}.`) } } break;
      case 'addEquip': { const T = P.field.find(x => x.u === r.to); if (T) { T.eq.push({ u: r.u, id: r.id }); env.log(`${NM(P)} toma ${CN(r.id)} y lo Equipa a ${CN(T.id)}.`) } else P.disc.push({ u: r.u, id: r.id }) } break;
      case 'raise': if (F && F.fallen) { F.fallen = false; env.log(`${CN(F.id)} se Reanima.`) } break;
      case 'toHand': if (F) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); if (F.stolen) env.req({ act: 'addHand', id: F.id, u: F.u }); else P.hand.push({ u: F.u, id: F.id }); env.log(`${CN(F.id)} vuelve a la mano de su dueño.`) } break;
      case 'destroyLoc': if (P.loc && P.loc.u === r.u) { env.log(`${CN(P.loc.id)} se Destruye.`); P.disc.push(P.loc); P.loc = null } break;
      case 'destroyMin': { const i = P.mins.findIndex(x => x.u === r.u); if (i >= 0) { const c = P.mins.splice(i, 1)[0]; P.disc.push({ u: c.u, id: c.id }); env.log(`El Mineral ${CN(c.id)} se Destruye.`) } } break;
      case 'tapMin': { const av = P.mins.filter(x => !x.tap).sort((a, b) => minVal(P, b) - minVal(P, a)); const n = Math.min(r.n || 1, av.length); av.slice(0, n).forEach(x => x.tap = true); env.log(`${n} Mineral${n === 1 ? '' : 'es'} de ${NM(P)} queda${n === 1 ? '' : 'n'} Agotado${n === 1 ? '' : 's'}.`) } break;
      case 'life': changeLife(env, r.n, r.n < 0 ? ' (efecto o ataque del rival)' : ''); break;
      case 'discardRandom': { const n = Math.min(r.n || 1, P.hand.length); for (let i = 0; i < n; i++) { const c = P.hand.splice(Math.floor(Math.random() * P.hand.length), 1)[0]; P.disc.push(c); env.log(`${NM(P)} Descarta ${CN(c.id)}.`) } } break;
      case 'draw': draw(env, r.n || 1); break;
      case 'sacrifice': { const up = P.field.filter(x => !x.fallen); const it = await pickOne(env, 'Tenés que Destruir uno de tus Personajes En pie', up.map(x => Object.assign(itemOwn(x), { score: -val(x.id) })), false); if (it) await destroyOwn(env, it.ref, 'effect') } break;
      case 'mod': if (F && isImmune(F) && ((r.a || 0) < 0 || (r.d || 0) < 0)) { env.log(`${CN(F.id)} no puede perder Ataque ni Defensa por el rival.`); break } if (F) { F.tmp.push({ a: r.a || 0, d: r.d || 0, until: r.perm ? 1e9 : (r.until || P.turn.n + 1) }); env.log(`${CN(F.id)} recibe ${r.a ? (r.a > 0 ? '+' : '') + r.a + ' de Ataque' : ''}${r.a && r.d ? ' y ' : ''}${r.d ? (r.d > 0 ? '+' : '') + r.d + ' de Defensa' : ''}${r.perm ? '' : ' hasta el final del turno'}.`) } break;
      case 'steal': if (F && isImmune(F)) { env.log(`${CN(F.id)} no puede ser controlado por el rival.`); break } if (F) { P.field.splice(P.field.indexOf(F), 1); for (const o of F.eq) P.disc.push(o); env.req({ act: 'gift', id: F.id, u: F.u, fallen: F.fallen, back: !!r.back, rush: !!r.rush }); env.log(`${NM(P)} pierde el control de ${CN(F.id)}.`) } break;
      case 'gift': { const G = placeField(P, { u: r.u, id: r.id }, { fallen: !!r.fallen, stolen: true, back: !!r.back, t: P.turn.n }); if (r.rush) G.stolenRush = true; env.log(`${NM(P)} toma el control de ${CN(r.id)}${r.back ? ' hasta el final del turno' : ''}.`) } break;
      case 'giveBack': if (P.field.length < 5) { placeField(P, { u: r.u, id: r.id }, { fallen: !!r.fallen }); env.log(`${CN(r.id)} vuelve al Campo de batalla de ${NM(P)}.`) } else P.disc.push({ u: r.u, id: r.id }); break;
      case 'addDisc': P.disc.push({ u: r.u, id: r.id, sealed: !!r.seal }); break;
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
      for (const s of sources(P)) {
        if (s.e.kind !== 'redirect' || !usedOk(P, key(s), s.e.once)) continue;
        const others = P.field.filter(x => x !== F && !x.fallen); if (!others.length) continue;
        if (!(await env.confirm(`${B(q.by).n} ataca a ${B(F.id).n}. ¿Usar ${s.card.n} para que el ataque vaya a otro de tus Personajes?`, true))) continue;
        const st = stats(P, env.O); const it = await pickOne(env, 'Elegí quién recibe el ataque', others.map(x => Object.assign(itemOwn(x), { score: st.get(x.u).D })), true); if (!it) continue;
        markUsed(P, key(s), s.e.once); env.log(`Efecto de ${CN(s.card.id)}: el ataque va hacia ${CN(it.id)}.`); return { redirect: it.u }
      }
      return { dodge: false }
    }
    return {}
  }

  return { newPlayer, stats, pub, sources, condOk, minVal, mineralLimit, canMineral, costOf, bestPay, payInfo, canInvoke, canEquip, draw, changeLife, destroyOwn, fallOwn, runOps, onInvoked, toMineral, invoke, equip, usable, useEffect, attackOptions, combatNumbers, attack, beginTurn, endTurn, applyReq, answer, placeField, placeLoc, val, key, usedOk, markUsed, shuffle }
})();
if (typeof module !== 'undefined') module.exports = XR;
