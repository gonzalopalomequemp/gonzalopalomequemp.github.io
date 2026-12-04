'use strict';
/* =========================================================
   Xunniverse · rival controlado por la IA (fase 2)
   Juega con el mismo motor de reglas que la mesa: baja Minerales,
   Invoca buscando resonar, usa sus efectos automáticos cuando le
   conviene, Equipa, ataca con criterio y descarta hasta 6.
   ========================================================= */
const XBot = (() => {
  const B = id => XE.BY[id];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const LINES = ['…', 'La oscuridad no tiene apuro.', 'Interesante jugada.', 'Tus minerales brillan poco.', 'Seguí intentando.', 'Ya veremos quién queda en pie.'];

  class Bot {
    constructor(name, send, opts = {}) {
      this.send0 = send; this.P = XR.newPlayer(name); this.O = null; this.alive = true; this.delay = opts.delay ?? 700; this.q = Promise.resolve(); this.qid = 0; this.waiting = {}; this.myTurn = false; this.deckFn = opts.deck;
      const self = this;
      this.env = {
        P: this.P, get O() { return self.O },
        log: (h, cls) => self.send({ t: 'log', text: h, cls: cls === 'sys' ? 'sys' : 'op' }),
        req: r => self.send(Object.assign({ t: 'req' }, r)),
        ask: q => new Promise(res => { const id = ++self.qid; self.waiting[id] = res; self.send({ t: 'ask', qid: id, q }); setTimeout(() => { if (self.waiting[id]) { delete self.waiting[id]; res({}) } }, 30000) }),
        sync: () => self.sync(),
        pick: async (title, items, o) => { const s = [...items].sort((a, b) => (b.score || 0) - (a.score || 0)); return s.slice(0, Math.max(o.min || 1, Math.min(o.max || 1, s.length))) },
        confirm: async () => true,
        note: () => { },
        lost: why => { self.P.over = true; self.sync(); self.send({ t: 'over', why }) }
      };
    }
    send(m) { if (this.alive) this.send0(JSON.parse(JSON.stringify(m))) }
    stop() { this.alive = false }
    sync() { this.send({ t: 'state', pub: XR.pub(this.P, this.O, { myTurn: this.myTurn }) }) }
    receive(m) {
      if (!this.alive) return;
      if (m.t === 'ans') { const r = this.waiting[m.qid]; if (r) { delete this.waiting[m.qid]; r(m.a) } return }
      if (m.t === 'state') { this.O = m.pub; return }
      this.q = this.q.then(() => this.handle(m)).catch(e => console.error('IA', e))
    }
    async handle(m) {
      const env = this.env;
      switch (m.t) {
        case 'hello': this.send({ t: 'hello', name: this.P.name, saved: false }); break;
        case 'start': await this.init(m.guestFirst); break;
        case 'pass': this.turn(m.n + 1); break;
        case 'req': await XR.applyReq(env, m); this.sync(); break;
        case 'ask': { const a = await XR.answer(env, m.q); this.send({ t: 'ans', qid: m.qid, a }); this.sync() } break;
        case 'chat': if (Math.random() < .7) setTimeout(() => this.send({ t: 'chat', text: LINES[Math.floor(Math.random() * LINES.length)] }), 900); break;
        case 'over': this.P.over = true; break;
      }
    }
    async init(botFirst) {
      const P = this.P; const ids = this.deckFn ? this.deckFn() : randomDeckIds();
      P.deck = XR.shuffle(ids.map(id => ({ u: 'b' + Math.random().toString(36).slice(2, 9), id })));
      for (let i = 0; i < 4; i++) P.hand.push(P.deck.shift());
      if (!P.hand.some(c => this.mineralOk(c))) { P.deck.push(...P.hand); P.hand = []; XR.shuffle(P.deck); for (let i = 0; i < 4; i++) P.hand.push(P.deck.shift()); this.env.log(`<b>${P.name}</b> hace Mulligan.`) }
      P.first = botFirst; this.sync();
      if (botFirst) setTimeout(() => this.turn(1), this.delay * 1.5)
    }
    mineralOk(c) { const k = B(c.id); return k.t === 'U' || (k.t === 'P' && k.cl === 'Con efecto') }

    async turn(n) {
      if (!this.alive || this.P.over) return; const P = this.P, env = this.env; this.myTurn = true;
      await XR.beginTurn(env, { n, noDraw: n === 1 }); this.sync(); await wait(this.delay);
      if (P.over) return;
      // Minerales
      for (let k = 0; k < XR.mineralLimit(P); k++) { const c = this.pickMineral(); if (!c) break; await XR.toMineral(env, c); this.sync(); await wait(this.delay * .7) }
      await this.useEffects('pre');
      // Invocar
      for (let g = 0; g < 6; g++) { const c = this.pickInvoke(); if (!c) break; const pay = XR.bestPay(P, B(c.id), XR.costOf(P, this.O, B(c.id))); await XR.invoke(env, c, pay ? pay.sel : []); this.sync(); await wait(this.delay) }
      if (!P.loc) { const u = P.hand.filter(c => B(c.id).t === 'U' && !XR.canInvoke(P, this.O, c, true)).sort((a, b) => (B(b.id).c || 0) - (B(a.id).c || 0))[0]; if (u) { const pay = XR.bestPay(P, B(u.id), XR.costOf(P, this.O, B(u.id))); await XR.invoke(env, u, pay ? pay.sel : []); this.sync(); await wait(this.delay) } }
      await this.useEffects('recharge');
      for (let g = 0; g < 3; g++) { const c = this.pickInvoke(); if (!c) break; const pay = XR.bestPay(P, B(c.id), XR.costOf(P, this.O, B(c.id))); await XR.invoke(env, c, pay ? pay.sel : []); this.sync(); await wait(this.delay) }
      // Equipar
      const obs = P.hand.filter(c => B(c.id).t === 'O');
      for (const ob of obs) {
        const st = XR.stats(P, this.O); const tg = P.field.filter(F => !F.fallen && !XR.canEquip(P, ob, F, true)).sort((a, b) => st.get(b.u).A - st.get(a.u).A)[0];
        if (tg) { await XR.equip(env, ob, tg); this.sync(); await wait(this.delay); break }
      }
      await this.useEffects('combat');
      // Combate
      for (let round = 0; round < 12; round++) {
        if (P.over || !this.alive) return;
        const choice = this.pickAttack(); if (!choice) break;
        await XR.attack(env, choice.F, choice.tg); this.sync(); await wait(this.delay * 1.4)
      }
      await XR.endTurn(env); this.myTurn = false; this.sync();
      if (P.over) return;
      env.log(`<b>${P.name}</b> termina su turno.`);
      this.send({ t: 'pass', n })
    }
    pickMineral() {
      const P = this.P; const total = P.mins.reduce((a, x) => a + XR.minVal(P, x), 0);
      if (total >= 36 && P.hand.length < 5) return null;
      const el = P.hand.filter(c => this.mineralOk(c) && !XR.canMineral(P, c, true)); if (!el.length) return null;
      const persons = P.hand.filter(c => B(c.id).t === 'P');
      if (el.length === P.hand.length && persons.length <= 1 && total >= 15) return null;
      const want = new Set(P.hand.flatMap(c => B(c.id).af)); const haveU = !!P.loc || P.hand.filter(c => B(c.id).t === 'U').length > 1;
      const score = c => { const b = B(c.id); let s = (b.m || 0) * 2; if (b.t === 'U') s += haveU ? 10 : 3; if (b.mt.some(x => want.has(x))) s += 6; if (b.t === 'P') s -= ((b.a || 0) + (b.d || 0)) * .35; return s };
      return el.sort((a, b) => score(b) - score(a))[0]
    }
    pickInvoke() {
      const P = this.P; return P.hand.filter(c => B(c.id).t === 'P' && !XR.canInvoke(P, this.O, c, true)).sort((a, b) => XR.val(b.id) - XR.val(a.id))[0] || null
    }
    good(u, phase) {
      const P = this.P, O = this.O || { field: [] }; const e = u.s.e; const c = e.cost; const ups = O.field.filter(f => !f.fallen), downs = O.field.filter(f => f.fallen);
      if (c) {
        if (c.c === 'discard' && P.hand.length < 4) return false;
        if (c.c === 'tapThis' && phase !== 'combat') return false;
        if (c.c === 'life' && P.life <= 25) return false;
        if (c.c === 'fallOwn' || c.c === 'destroyOwn') { const cheap = P.field.filter(F => F !== u.s.F).sort((a, b) => XR.val(a.id) - XR.val(b.id))[0]; if (!cheap || XR.val(cheap.id) > 22) return false; return e.ops.some(o => o.op === 'oppLife' && o.n <= -6) || e.ops.some(o => o.op === 'fallOpp' && ups.length) || e.ops.some(o => o.op === 'destroyOpp' && O.field.some(f => (B(f.id).c || 0) <= (B(cheap.id).c || 0) && XR.val(f.id) > XR.val(cheap.id))) }
        if (c.c === 'destroyThis' && !e.ops.some(o => o.op === 'oppLife' || o.op === 'destroyOpp' || (o.op === 'myLife' && P.life < 30) || (o.op === 'recharge' && P.mins.filter(x => x.tap).length >= 3))) return false;
      }
      return e.ops.every(o => {
        switch (o.op) {
          case 'fallOpp': return ups.some(f => !o.max || (B(f.id).c || 0) <= o.max);
          case 'destroyOpp': return O.field.some(f => (o.fallen == null || !!f.fallen === o.fallen) && (!o.max || (B(f.id).c || 0) <= o.max));
          case 'bounce': return ups.some(f => (B(f.id).c || 0) <= o.max);
          case 'recharge': return phase === 'recharge' && P.mins.some(x => x.tap) && P.hand.some(h => B(h.id).t === 'P');
          case 'reanimate': return P.field.some(F => F.fallen);
          case 'tempSelf': case 'tempOwn': case 'tempChoice': return phase === 'combat' && P.field.some(F => !F.fallen);
          case 'grantRush': return phase === 'combat' && P.field.some(F => F.t === P.turn.n);
          case 'freeInvoke': case 'payInvoke': return P.field.length < 5;
          case 'draw': return P.hand.length < 6;
          case 'search': return true;
          case 'steal': return P.field.length < 5 && O.field.some(f => !f.stolen && !(O.immune || []).includes(f.u) && (!o.cl || B(f.id).cl === o.cl) && (!o.max || (B(f.id).c || 0) <= (o.locMax && P.loc ? o.locMax.max : o.max)) && (!o.fallen || f.fallen) && (!o.up || !f.fallen) && (o.back ? phase === 'combat' && !f.fallen : true));
          case 'stealEquip': return O.field.some(f => (f.eqU || []).length) && P.field.some(F => !F.fallen);
          case 'handReset': return P.hand.length <= 1 && P.life > 30;
          case 'swap': return false;
          case 'shield': return phase === 'combat';
          case 'kennAxis': return phase === 'combat';
          case 'discardSelf': return P.hand.length >= 2;
          case 'tapOpp': return O.mins ? O.mins.some(x => !x.tap) : true;
          case 'reviveSelf': return P.field.length < 5;
          default: return true
        }
      })
    }
    async useEffects(phase) {
      for (let g = 0; g < 8; g++) {
        const list = XR.usable(this.P, this.O, true).filter(u => u.auto && u.ok && this.good(u, phase));
        if (!list.length) return;
        await XR.useEffect(this.env, list[0]); this.sync(); await wait(this.delay)
      }
    }
    pickAttack() {
      const P = this.P, O = this.O; if (!O) return null; let best = null;
      for (const F of P.field) {
        const opt = XR.attackOptions(P, O, F); if (opt.why) continue;
        for (const tg of opt.targets) {
          const { A, D } = XR.combatNumbers(P, O, F, tg); let sc = -1;
          if (tg.kind === 'life') sc = 50 + A * 2;
          else if (tg.kind === 'loc') sc = 20;
          else if (tg.f.fallen) sc = 60 + XR.val(tg.f.id);
          else if (A > D) sc = 40 + XR.val(tg.f.id);
          else if (A === D && XR.val(tg.f.id) > XR.val(F.id)) sc = 15 + XR.val(tg.f.id) - XR.val(F.id);
          if (sc > 0 && (!best || sc > best.sc)) best = { F, tg, sc }
        }
      }
      return best
    }
  }
  function randomDeckIds() {
    const SIX = XE.SIX, sh = XR.shuffle; const afs = sh([...SIX]).slice(0, 2); const want = { Psin: 14, Pcon: 10, O: 6, U: 5 }; const out = [];
    const cat = c => c.t === 'P' ? (c.cl === 'Con efecto' ? 'Pcon' : 'Psin') : c.t;
    for (const k in want) { const pool = sh(XE.CARDS.filter(c => cat(c) === k)).sort((a, b) => ((a.af.some(x => afs.includes(x)) || a.mt.some(x => afs.includes(x))) ? 0 : 1) - ((b.af.some(x => afs.includes(x)) || b.mt.some(x => afs.includes(x))) ? 0 : 1) + (Math.random() - .5) * .9); out.push(...pool.slice(0, want[k]).map(c => c.id)) }
    return out
  }
  return { Bot, randomDeckIds }
})();
if (typeof module !== 'undefined') module.exports = XBot;
