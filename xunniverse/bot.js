'use strict';
/* =========================================================
   Xunniverse · rival controlado por la IA («Kotar (IA)»)
   Juega con un mazo al azar y las reglas básicas: baja Minerales,
   Invoca pagando el Coste (buscando resonar), Equipa Objetos,
   ataca cuando le conviene y descarta hasta 6. Usa los mismos
   mensajes que un rival en línea, así que la mesa no cambia.
   ========================================================= */
const BOT_NAME = 'Kotar (IA)';
const wait = ms => new Promise(r => setTimeout(r, ms));
const BOT_LINES = ['…', 'La oscuridad no tiene apuro.', 'Interesante jugada.', 'Tus minerales brillan poco.', 'Seguí intentando.', 'Ya veremos quién queda en pie.'];

class Bot {
  constructor() {
    this.s = { name: BOT_NAME, life: 60, deck: [], hand: [], field: [], mins: [], loc: null, disc: [] };
    this.turnN = 0; this.myTurn = false; this.opp = null; this.n = 0; this.alive = true; this.deckOut = false; this.over = false;
  }
  uid() { return 'b' + (++this.n) + Math.random().toString(36).slice(2, 5) }
  stop() { this.alive = false }
  send(m) { if (!this.alive) return; m.from = 'bot'; const c = JSON.parse(JSON.stringify(m)); setTimeout(() => onMsg(c), 0) }
  log(html) { this.send({ t: 'log', text: html, cls: 'op' }) }
  get me() { return `<b>${esc(BOT_NAME)}</b>` }
  cn(id) { return `<b>${esc(BY[id].n)}</b>` }
  avail() { return sum(this.s.mins.filter(x => !x.tap).map(x => BY[x.id].m || 0)) }
  pub() {
    const m = this.s; return {
      name: m.name, life: m.life, hand: m.hand.length, deck: m.deck.length, disc: m.disc.map(c => c.id),
      field: m.field.map(f => ({ u: f.u, id: f.id, fallen: f.fallen, ma: f.ma || 0, md: f.md || 0, eq: f.eq ? f.eq.id : null })),
      mins: m.mins.map(x => ({ u: x.u, id: x.id, tap: x.tap })), loc: m.loc ? { u: m.loc.u, id: m.loc.id } : null,
      avail: this.avail(), myTurn: this.myTurn, turnN: this.turnN
    }
  }
  sync() { this.send({ t: 'state', pub: this.pub() }) }

  /* ---------- mensajes de la mesa ---------- */
  onMsg(m) {
    if (!this.alive) return;
    switch (m.t) {
      case 'hello': this.send({ t: 'hello', name: BOT_NAME, saved: false, turnN: 0 }); break;
      case 'start': this.init(m.guestFirst); break;
      case 'state': this.opp = m.pub; break;
      case 'pass': this.turnN = (this.opp && this.opp.turnN || this.turnN) + 1; this.beginTurn(); break;
      case 'req': this.applyReq(m); break;
      case 'chat': if (Math.random() < .7) setTimeout(() => this.send({ t: 'chat', text: BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)] }), 900); break;
      case 'over': this.over = true; this.log(`${this.me}: «Esta vez la luz ganó.»`); break;
    }
  }

  /* ---------- preparación ---------- */
  init(botFirst) {
    const d = randomDeck(); this.s.deck = shuffle(d.ids.map(id => ({ u: this.uid(), id })));
    for (let i = 0; i < 4; i++) this.s.hand.push(this.s.deck.shift());
    if (!this.s.hand.some(c => this.canMineral(c.id))) {   // sin cartas para Mineral: Mulligan
      this.s.deck.push(...this.s.hand); this.s.hand = []; shuffle(this.s.deck); for (let i = 0; i < 4; i++) this.s.hand.push(this.s.deck.shift());
      setTimeout(() => this.log(`${this.me} hace Mulligan.`), 300);
    }
    this.sync();
    setTimeout(() => this.log(`${this.me} juega con un mazo ${d.name.replace('Al azar · ', 'de afinidad ').toLowerCase()}.`), 200);
    if (botFirst) { this.turnN = 1; setTimeout(() => this.takeTurn(), 1200) }
  }
  canMineral(id) { const c = BY[id]; return c.t === 'U' || (c.t === 'P' && c.cl === 'Con efecto') }

  beginTurn() {
    const m = this.s; this.myTurn = true; let re = 0;
    m.field.forEach(f => { if (f.fallen) { f.fallen = false; re++ } }); m.mins.forEach(x => x.tap = false);
    this.log(`Turno de ${this.me}: Reanima ${re} Caído${re === 1 ? '' : 's'} y Recarga sus Minerales.`);
    if (m.deck.length) { m.hand.push(m.deck.shift()); this.log(`${this.me} roba una carta.`) }
    else { this.deckOut = true; this.log(`${this.me} debe Robar con el mazo vacío: pierde al final de este turno.`) }
    this.sync(); this.takeTurn()
  }

  /* ---------- el turno ---------- */
  async takeTurn() {
    this.myTurn = true; const m = this.s; await wait(1100); if (!this.alive || this.over) return;
    // 1 · Minerales
    for (let k = 0; k < 2; k++) {
      const c = this.pickMineral(); if (!c) break;
      m.hand.splice(m.hand.indexOf(c), 1); m.mins.push({ u: c.u, id: c.id, tap: false });
      const b = BY[c.id]; this.log(`${this.me} baja ${this.cn(c.id)} a su Zona de minerales (+${b.m} ${b.mt.length ? b.mt.join('/').toLowerCase() : 'sin color'}).`);
      this.sync(); await wait(800)
    }
    // 2 · Invocar Personajes (el más fuerte que pueda pagar)
    for (let guard = 0; guard < 6; guard++) {
      const c = this.pickInvoke(); if (!c) break; await this.invoke(c); await wait(900)
    }
    // 3 · Ubicación
    if (!m.loc) { const u = m.hand.filter(c => BY[c.id].t === 'U' && (BY[c.id].c || 0) <= this.avail()).sort((a, b) => (BY[b.id].c || 0) - (BY[a.id].c || 0))[0]; if (u) { await this.invoke(u); await wait(800) } }
    // 4 · Equipar 1 Objeto
    const ob = m.hand.find(c => BY[c.id].t === 'O'); const tgt = m.field.filter(f => !f.eq && !f.fallen).sort((a, b) => this.atk(b) - this.atk(a))[0];
    if (ob && tgt) {
      m.hand.splice(m.hand.indexOf(ob), 1); tgt.eq = { u: ob.u, id: ob.id };
      const fx = BY[ob.id].fx.split('\n')[0]; const a = +((fx.match(/\+(\d+) de Ataque/) || [])[1] || 0), d = +((fx.match(/\+(\d+) de Defensa/) || [])[1] || 0);
      tgt.eqA = a; tgt.eqD = d; tgt.ma = (tgt.ma || 0) + a; tgt.md = (tgt.md || 0) + d;
      this.log(`${this.me} Equipa ${this.cn(ob.id)} a ${this.cn(tgt.id)}${a || d ? ` (${a ? '+' + a + ' de Ataque' : ''}${a && d ? ', ' : ''}${d ? '+' + d + ' de Defensa' : ''})` : ''}.`);
      this.sync(); await wait(900)
    }
    // 5 · Combate
    for (const f of [...m.field]) {
      if (!this.alive || this.over) return;
      if (!m.field.includes(f) || f.fallen || f.t === this.turnN) continue;
      const tg = this.pickTarget(f); if (!tg) continue;
      await this.attack(f, tg); await wait(1300)
    }
    // 6 · Final
    while (m.hand.length > 6) { const c = m.hand.sort((a, b) => this.value(a.id) - this.value(b.id)).shift(); m.disc.push(c); this.log(`${this.me} Descarta ${this.cn(c.id)} por tener más de 6 cartas.`) }
    if (this.deckOut) { this.over = true; this.sync(); this.send({ t: 'over', why: `${BOT_NAME} se quedó sin cartas en el mazo.` }); return }
    this.myTurn = false; this.log(`${this.me} termina su turno.`); this.sync(); this.send({ t: 'pass' })
  }

  /* ---------- decisiones ---------- */
  atk(f) { return (BY[f.id].a || 0) + (f.ma || 0) }
  def(f) { return (BY[f.id].d || 0) + (f.md || 0) }
  value(id) { const c = BY[id]; return c.t === 'P' ? (c.a || 0) + (c.d || 0) + (c.c || 0) * .5 : (c.c || 8) }
  wantedColors() { const s = new Set(); this.s.hand.forEach(c => BY[c.id].af.forEach(x => s.add(x))); return s }
  pickMineral() {
    const m = this.s; const total = sum(m.mins.map(x => BY[x.id].m || 0));
    if (total >= 34 && m.hand.length < 5) return null;           // ya tiene Mineral de sobra
    const el = m.hand.filter(c => this.canMineral(c.id)); if (!el.length) return null;
    const persons = m.hand.filter(c => BY[c.id].t === 'P');
    if (el.length === m.hand.length && persons.length <= 1 && total >= 15) return null;   // no se queda sin nada que jugar
    const want = this.wantedColors(); const haveU = !!m.loc || m.hand.filter(c => BY[c.id].t === 'U').length > 1;
    const score = c => { const b = BY[c.id]; let s = (b.m || 0) * 2; if (b.t === 'U') s += haveU ? 10 : 4; if (b.mt.some(x => want.has(x))) s += 6; if (b.t === 'P') s -= ((b.a || 0) + (b.d || 0)) * .35; return s };
    return el.sort((a, b) => score(b) - score(a))[0]
  }
  pickInvoke() {
    const m = this.s; if (m.field.length >= 5) return null; const av = this.avail();
    return m.hand.filter(c => BY[c.id].t === 'P' && (BY[c.id].c || 0) <= av).sort((a, b) => this.value(b.id) - this.value(a.id))[0] || null
  }
  bestPay(card) {
    const avail = this.s.mins.filter(x => !x.tap), cost = card.c || 0; if (!cost) return { sel: [], tot: 0, res: false };
    let best = null;
    const n = Math.min(avail.length, 16);
    for (let k = 1; k < (1 << n); k++) {
      let t = 0, r = false, c = 0; for (let i = 0; i < n; i++) if (k & (1 << i)) { const b = BY[avail[i].id]; t += b.m || 0; r = r || (card.af.length > 0 && b.mt.some(x => card.af.includes(x))); c++ }
      if (t < cost) continue; const sc = [r ? 0 : 1, t - cost, c];
      if (!best || sc[0] < best.sc[0] || (sc[0] === best.sc[0] && (sc[1] < best.sc[1] || (sc[1] === best.sc[1] && sc[2] < best.sc[2])))) best = { k, sc, t, r }
    }
    if (!best) return null;
    return { sel: avail.filter((x, i) => best.k & (1 << i)), tot: best.t, res: best.r }
  }
  async invoke(c) {
    const m = this.s, b = BY[c.id]; const pay = this.bestPay(b); if (!pay) return;
    pay.sel.forEach(x => x.tap = true); m.hand.splice(m.hand.indexOf(c), 1);
    if (b.t === 'P') m.field.push({ u: c.u, id: c.id, fallen: false, ma: 0, md: 0, eq: null, t: this.turnN });
    else { if (m.loc) { m.disc.push(m.loc); this.log(`${this.cn(m.loc.id)} se Destruye: entra una Ubicación nueva.`) } m.loc = { u: c.u, id: c.id } }
    this.log(`${this.me} Invoca ${this.cn(c.id)} pagando ${pay.tot} de Mineral${pay.res ? ' · <span class="res">resuena</span>' : ''}.`);
    this.sync()
  }
  pickTarget(f) {
    const o = this.opp; if (!o) return null; const A = this.atk(f);
    const up = o.field.filter(x => !x.fallen), down = o.field.filter(x => x.fallen);
    if (!up.length) {
      if (down.length && Math.random() < .35) return { kind: 'pers', f: down.sort((a, b) => (BY[b.id].c || 0) - (BY[a.id].c || 0))[0] };
      return { kind: 'life' }
    }
    if (down.length) return { kind: 'pers', f: down.sort((a, b) => (BY[b.id].c || 0) - (BY[a.id].c || 0))[0] };
    const D = x => (BY[x.id].d || 0) + (x.md || 0);
    const wins = up.filter(x => D(x) < A).sort((a, b) => this.value(b.id) - this.value(a.id));
    if (wins.length) return { kind: 'pers', f: wins[0] };
    const ties = up.filter(x => D(x) === A && this.value(x.id) > this.value(f.id));
    if (ties.length) return { kind: 'pers', f: ties[0] };
    return null
  }
  async attack(f, tg) {
    const A = this.atk(f);
    if (tg.kind === 'life') { this.log(`${this.me} ataca con ${this.cn(f.id)} directo a la Vida (${A} de daño).`); this.send({ t: 'req', act: 'life', n: -A }); return }
    const d = tg.f;
    if (d.fallen) { this.log(`${this.me} ataca con ${this.cn(f.id)} a ${this.cn(d.id)}, que está Caído.`); this.send({ t: 'req', act: 'destroy', u: d.u }); return }
    const D = (BY[d.id].d || 0) + (d.md || 0);
    this.log(`${this.me} ataca con ${this.cn(f.id)} (${A}) a ${this.cn(d.id)} (Defensa ${D}).`);
    if (A >= D) this.send({ t: 'req', act: 'fall', u: d.u });
    if (A <= D) this.fall(f);
    this.sync()
  }
  fall(f) {
    f.fallen = true; let t = `${this.cn(f.id)} queda Caído`;
    if (f.eq) { this.s.disc.push(f.eq); f.ma -= f.eqA || 0; f.md -= f.eqD || 0; f.eqA = f.eqD = 0; t += ` y su Objeto ${this.cn(f.eq.id)} se Destruye`; f.eq = null }
    this.log(t + '.')
  }
  destroy(f) { const m = this.s; m.field.splice(m.field.indexOf(f), 1); if (f.eq) m.disc.push(f.eq); m.disc.push({ u: f.u, id: f.id }); this.log(`${this.cn(f.id)} se Destruye.`) }

  /* ---------- lo que el jugador le hace a la IA ---------- */
  applyReq(r) {
    const m = this.s; const f = r.u ? m.field.find(x => x.u === r.u) : null;
    switch (r.act) {
      case 'fall': if (f && !f.fallen) this.fall(f); break;
      case 'destroy': if (f) this.destroy(f); break;
      case 'raise': if (f) { f.fallen = false; this.log(`${this.cn(f.id)} se Reanima.`) } break;
      case 'mod': if (f) { f.ma = r.ma; f.md = r.md; this.log(`${this.cn(f.id)} queda con ${r.ma >= 0 ? '+' : ''}${r.ma} de Ataque y ${r.md >= 0 ? '+' : ''}${r.md} de Defensa.`) } break;
      case 'toHand': if (f) { m.field.splice(m.field.indexOf(f), 1); if (f.eq) m.disc.push(f.eq); m.hand.push({ u: f.u, id: f.id }); this.log(`${this.cn(f.id)} vuelve a la mano de ${this.me}.`) } break;
      case 'destroyLoc': if (m.loc && m.loc.u === r.u) { this.log(`${this.cn(m.loc.id)} se Destruye.`); m.disc.push(m.loc); m.loc = null } break;
      case 'destroyMin': { const i = m.mins.findIndex(x => x.u === r.u); if (i >= 0) { const c = m.mins.splice(i, 1)[0]; m.disc.push({ u: c.u, id: c.id }); this.log(`El Mineral ${this.cn(c.id)} se Destruye.`) } } break;
      case 'tapMin': { const x = m.mins.find(x => x.u === r.u); if (x) { x.tap = true; this.log(`El Mineral ${this.cn(x.id)} queda Agotado.`) } } break;
      case 'discardRandom': if (m.hand.length) { const c = m.hand.splice(Math.floor(Math.random() * m.hand.length), 1)[0]; m.disc.push(c); this.log(`${this.me} Descarta al azar ${this.cn(c.id)}.`) } break;
      case 'life':
        m.life += r.n; this.log(`${this.me} ${r.n < 0 ? 'pierde' : 'gana'} ${Math.abs(r.n)} de Vida → <b>${m.life}</b>.`);
        if (m.life <= 0 && !this.over) { this.over = true; this.sync(); this.send({ t: 'over' }); return }
        break;
    }
    this.sync()
  }
}

/* ---------- botón «Jugar contra la IA» ---------- */
function playAI() {
  const name = checkName(); if (!name) return;
  if (!CARDS.length) { toast('Todavía se están cargando las cartas.'); return }
  NET.close(); LS.del('xv_game_IA');
  prepare(name, 'IA', 'host'); G.resumed = false;
  NET.bot = new Bot(); NET.connected = true; $('#connDot').className = 'dot on'; $('#roomCode').textContent = 'contra la IA';
  NET.send({ t: 'hello', name: G.me.name, saved: false, turnN: 0 });
}
$('#btnAI').onclick = playAI;
