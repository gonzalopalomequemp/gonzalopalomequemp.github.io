'use strict';
/* =========================================================
   Xunniverse · mesa online (fase 3: reglas estrictas y efectos automáticos)
   Dos jugadores, conexión directa entre navegadores (PeerJS).
   Cada jugador controla sus propias cartas; las acciones sobre
   cartas del rival se envían como pedidos y las aplica su dueño.
   ========================================================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const IMG = id => `img/ORG-${String(id).padStart(3, '0')}.jpg`;
const BACK = 'img/back.jpg';
const SIX = ['Rojo', 'Verde', 'Azul', 'Amarillo', 'Negro', 'Blanco'];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } },
  del(k) { try { localStorage.removeItem(k) } catch (e) { } }
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
const sum = a => a.reduce((x, y) => x + y, 0);
let CARDS = [], BY = {};

/* ---------------- utilidades de interfaz ---------------- */
function toast(t, ms = 2600) { const el = $('#toast'); el.innerHTML = t; el.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.add('hidden'), ms) }
function zoom(id) { if (!id) return; const z = $('#zoom'); $('#zoomImg').src = IMG(id); z.classList.add('has') }
function closeMenu() { $('#menu').classList.add('hidden') }
function menu(ev, title, items) {
  ev.stopPropagation();
  const m = $('#menu'); m.innerHTML = (title ? `<h4>${esc(title)}</h4>` : '');
  items.filter(Boolean).forEach(it => {
    if (it === '-') { m.insertAdjacentHTML('beforeend', '<hr>'); return }
    const b = document.createElement('button'); b.textContent = it[0]; if (it[2]) b.className = it[2]; if (it[3]) b.title = it[3];
    b.onclick = e => { e.stopPropagation(); closeMenu(); if (it[2] === 'off') { if (it[3]) toast(esc(it[3])); return } it[1]() }; m.appendChild(b)
  });
  m.classList.remove('hidden');
  const r = m.getBoundingClientRect(); let x = ev.clientX, y = ev.clientY;
  if (x + r.width > innerWidth - 8) x = innerWidth - r.width - 8; if (y + r.height > innerHeight - 8) y = innerHeight - r.height - 8;
  m.style.left = Math.max(8, x) + 'px'; m.style.top = Math.max(8, y) + 'px';
}
document.addEventListener('click', closeMenu);
function modal(html, onReady) { $('#mBody').innerHTML = html; $('#modal').classList.remove('hidden'); onReady && onReady($('#mBody')) }
function closeModal() { $('#modal').classList.add('hidden') }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !modal.lock) closeModal() });
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id)) }
function cardImg(id, cls = '', extra = '') { return `<div class="card ${cls}" data-id="${id}" ${extra}><img src="${IMG(id)}" alt="${esc(BY[id]?.n)}" loading="lazy"></div>` }

/* ---------------- mazos ---------------- */
let DECKS = LS.get('xv_decks', []);
function saveDecks() { LS.set('xv_decks', DECKS) }
function cat(c) { return c.t === 'P' ? (c.cl === 'Con efecto' ? 'Pcon' : 'Psin') : c.t }
const CAT_N = { Psin: 'Personajes sin efecto', Pcon: 'Personajes con efecto', O: 'Objetos', U: 'Ubicaciones' };
const CAT_R = { Psin: [12, 15], Pcon: [8, 10], O: [5, 7], U: [3, 5] };
function randomDeck() {
  const afs = shuffle([...SIX]).slice(0, 2);
  const want = { Psin: 14, Pcon: 10, O: 6, U: 5 }; const out = [];
  for (const k in want) {
    const pool = shuffle(CARDS.filter(c => cat(c) === k)).sort((a, b) => {
      const sa = (a.af.some(x => afs.includes(x)) || a.mt.some(x => afs.includes(x))) ? 0 : 1;
      const sb = (b.af.some(x => afs.includes(x)) || b.mt.some(x => afs.includes(x))) ? 0 : 1;
      return sa - sb + (Math.random() - .5) * .9
    });
    out.push(...pool.slice(0, want[k]).map(c => c.id))
  }
  return { name: 'Al azar · ' + afs.join(' y '), ids: out }
}
function deckCode(ids) { return ids.map(i => i.toString(36)).join('.') }
function parseCode(s) { const ids = [...new Set(String(s).trim().split(/[.\s,]+/).map(x => parseInt(x, 36)).filter(x => BY[x]))]; return ids }
function fillDeckSelect() {
  const sel = $('#selDeck'); const cur = LS.get('xv_deck_sel', 0);
  sel.innerHTML = DECKS.map((d, i) => `<option value="${i}">${esc(d.name)} (${d.ids.length})</option>`).join('') + `<option value="rnd">Mazo al azar (se arma al empezar)</option>`;
  sel.value = DECKS[cur] ? String(cur) : 'rnd'; deckInfo()
}
function deckInfo() {
  const v = $('#selDeck').value; if (v === 'rnd') { $('#deckInfo').textContent = '35 cartas con dos afinidades al azar y la proporción recomendada.'; return }
  const d = DECKS[+v]; LS.set('xv_deck_sel', +v);
  $('#deckInfo').textContent = d.ids.length === 35 ? 'Listo: 35 cartas.' : `Ojo: tiene ${d.ids.length} cartas (el reglamento pide 35).`
}
$('#selDeck').onchange = deckInfo;
function chosenDeck() { const v = $('#selDeck').value; return v === 'rnd' ? randomDeck().ids : [...DECKS[+v].ids] }

/* ---------------- armado de mazo ---------------- */
let B = { idx: -1, ids: new Set() };
function openBuilder() {
  const v = $('#selDeck').value; B.idx = v === 'rnd' ? -1 : +v;
  if (B.idx >= 0) { B.ids = new Set(DECKS[B.idx].ids); $('#bName').value = DECKS[B.idx].name } else { B.ids = new Set(); $('#bName').value = '' }
  show('builder'); renderPool(); renderDeckList()
}
function renderPool() {
  const tx = $('#fText').value.toLowerCase().trim(), ty = $('#fType').value, af = $('#fAf').value;
  const list = CARDS.filter(c => (!ty || cat(c) === ty) && (!af || (af === 'none' ? (!c.af.length && !c.mt.length) : (c.af.includes(af) || c.mt.includes(af)))) && (!tx || (c.n + ' ' + c.fx + ' ' + c.ds).toLowerCase().includes(tx)));
  $('#pool').innerHTML = list.map(c => `<div class="pc ${B.ids.has(c.id) ? 'in' : ''}" data-id="${c.id}"><img src="${IMG(c.id)}" loading="lazy" alt="${esc(c.n)}"></div>`).join('') || '<p class="hint">Ninguna carta coincide.</p>';
}
function renderDeckList() {
  const ids = [...B.ids].map(i => BY[i]).sort((a, b) => (cat(a) > cat(b) ? 1 : cat(a) < cat(b) ? -1 : (a.c ?? 0) - (b.c ?? 0)));
  $('#dCount').textContent = ids.length; $('#dCount').className = ids.length === 35 ? 'ok' : '';
  $('#dMix').innerHTML = Object.keys(CAT_N).map(k => { const n = ids.filter(c => cat(c) === k).length; const [lo, hi] = CAT_R[k]; return `<span class="${n < lo || n > hi ? 'warn' : ''}">${CAT_N[k]}: <b>${n}</b> (${lo}–${hi})</span>` }).join('');
  $('#dList').innerHTML = ids.map(c => `<div class="dl" data-id="${c.id}"><span class="c">${c.c ?? '–'}</span><span class="n">${esc(c.n)}</span><span class="t">${{ P: 'Pers.', O: 'Obj.', U: 'Ubic.' }[c.t]}</span></div>`).join('');
}
$('#pool').addEventListener('click', e => { const el = e.target.closest('.pc'); if (!el) return; const id = +el.dataset.id; if (B.ids.has(id)) B.ids.delete(id); else { if (B.ids.size >= 35) { toast('El mazo ya tiene 35 cartas.'); return } B.ids.add(id) } el.classList.toggle('in', B.ids.has(id)); renderDeckList() });
$('#pool').addEventListener('mouseover', e => { const el = e.target.closest('.pc'); if (el) el.title = BY[el.dataset.id].n });
$('#dList').addEventListener('click', e => { const el = e.target.closest('.dl'); if (!el) return; B.ids.delete(+el.dataset.id); renderPool(); renderDeckList() });
['fText', 'fType', 'fAf'].forEach(id => $('#' + id).addEventListener('input', renderPool));
$('#btnBuilder').onclick = openBuilder;
$('#bBack').onclick = () => { show('lobby'); fillDeckSelect() };
$('#bNew').onclick = () => { B = { idx: -1, ids: new Set() }; $('#bName').value = ''; renderPool(); renderDeckList() };
$('#bRandom').onclick = () => { const d = randomDeck(); B.ids = new Set(d.ids); if (!$('#bName').value) $('#bName').value = d.name; renderPool(); renderDeckList() };
$('#bSave').onclick = () => {
  const name = $('#bName').value.trim() || 'Mi mazo'; const d = { name, ids: [...B.ids] };
  if (B.idx >= 0) DECKS[B.idx] = d; else { DECKS.push(d); B.idx = DECKS.length - 1 }
  saveDecks(); LS.set('xv_deck_sel', B.idx); toast(`Mazo «${esc(name)}» guardado (${d.ids.length} cartas).`)
};
$('#bDelete').onclick = () => { if (B.idx < 0) { toast('Este mazo todavía no está guardado.'); return } DECKS.splice(B.idx, 1); saveDecks(); B = { idx: -1, ids: new Set() }; $('#bName').value = ''; renderPool(); renderDeckList(); toast('Mazo borrado.') };
$('#bCode').onclick = () => modal(`<h3>Código del mazo</h3><p class="hint">Copiá este código para compartir el mazo, o pegá uno que te pasaron y tocá «Cargar».</p>
  <textarea id="codeTa" style="width:100%;height:110px;margin-top:10px;background:#07040f;color:#fff;border:1px solid var(--line);border-radius:9px;padding:10px;font:13px monospace">${deckCode([...B.ids])}</textarea>
  <div class="acts"><button class="ghost" onclick="closeModal()">Cerrar</button><button class="main" id="codeLoad">Cargar</button></div>`,
  b => b.querySelector('#codeLoad').onclick = () => { const ids = parseCode($('#codeTa').value).slice(0, 35); B.ids = new Set(ids); renderPool(); renderDeckList(); closeModal(); toast(`Se cargaron ${ids.length} cartas.`) });

/* ---------------- conexión ---------------- */
const NET = {
  bc: null, bot: null, relay: false, me: Math.random().toString(36).slice(2), connected: false,
  send(m) { m.from = this.me; if (this.bot) { const b = this.bot, c = JSON.parse(JSON.stringify(m)); setTimeout(() => b.receive(c), 0); return } try { if (this.bc) this.bc.postMessage(m); else if (this.relay) Relay.send(m) } catch (e) { console.warn(e) } },
  close() { try { this.bc && this.bc.close() } catch (e) { } if (this.relay) Relay.close(); if (this.bot) this.bot.stop(); clearInterval(this.helloTimer); this.bc = this.bot = null; this.relay = false; this.connected = false }
};
const LOCAL = new URLSearchParams(location.search).has('local');   // prueba en dos pestañas del mismo navegador
function setStatus(h) { $('#lobbyStatus').innerHTML = h }
function newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s }
function checkName() { const n = $('#inName').value.trim(); if (!n) { toast('Escribí tu nombre.'); $('#inName').focus(); return null } LS.set('xv_name', n); return n }
let lastUp = -1;
function relayStatus(st) {
  const dot = $('#connDot'); if (dot) dot.className = 'dot ' + (st.up ? 'on' : 'off');
  if (st.up && lastUp === 0 && G && G.started) addLog('Conexión recuperada.', 'sys', false);
  if (!st.up && lastUp > 0 && G && G.started) addLog('Se perdió la conexión a internet o al servidor. Reintentando…', 'sys', false);
  lastUp = st.up; NET.connected = st.up > 0;
  if (!G || G.started) return;
  if (G.role === 'host') setStatus(st.up ? `Sala creada. Pasale este código a tu rival:<b>${G.code}</b><span class="hint">Esperando que se una…</span>` : 'Conectando con el servidor…');
  else setStatus(st.up ? 'Buscando la sala…' : 'Conectando con el servidor…');
}
function useRelay(code) { NET.relay = true; lastUp = -1; Relay.connect(code, m => onMsg(m), relayStatus) }
function createRoom() {
  const name = checkName(); if (!name) return; NET.close(); const code = newCode(); prepare(name, code, 'host');
  if (LOCAL) { NET.bc = new BroadcastChannel('xv-' + code); NET.bc.onmessage = e => onMsg(e.data); setStatus(`Sala creada. Pasale este código a tu rival:<b>${code}</b>`); return }
  setStatus('Conectando con el servidor…'); useRelay(code);
  setTimeout(() => { if (!Relay.up && G && !G.started) setStatus('No se pudo conectar con ningún servidor. Revisá tu conexión a internet (o probá desde otra red) y volvé a crear la sala.') }, 12000)
}
function joinRoom() {
  const name = checkName(); if (!name) return; NET.close(); const code = $('#inCode').value.trim().toUpperCase(); if (code.length < 4) { toast('Escribí el código de la sala.'); return }
  prepare(name, code, 'guest');
  if (LOCAL) { NET.bc = new BroadcastChannel('xv-' + code); NET.bc.onmessage = e => onMsg(e.data); onConnected(); return }
  setStatus('Conectando con el servidor…'); useRelay(code);
  let tries = 0;
  NET.helloTimer = setInterval(() => {
    if (Relay.peer || (G && G.started)) { clearInterval(NET.helloTimer); return }
    if (Relay.up) { NET.send({ t: 'hello', name: G.P.name, saved: !!G.resumed }); tries++ }
    if (tries >= 12) { clearInterval(NET.helloTimer); setStatus('No encontramos la sala. Revisá el código y que tu rival tenga la sala abierta (si recargó la página, que la vuelva a crear).') }
  }, 2000)
}
function onConnected() { NET.connected = true; $('#connDot').className = 'dot on'; NET.send({ t: 'hello', name: G.P.name, saved: !!G.resumed }) }
$('#btnCreate').onclick = createRoom;
$('#btnJoin').onclick = joinRoom;
$('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom() });

/* ---------------- estado de la partida ---------------- */
let G;
const CB = id => BY[id];
function prepare(name, code, role) {
  const saved = LS.get('xv_game_' + code, null);
  G = { code, role, started: false, myTurn: false, P: XR.newPlayer(name), O: null, opName: 'Rival', resumed: false, over: false, q: Promise.resolve(), qid: 0, waiting: {}, attacker: null };
  if (saved && saved.P && saved.P.name === name && !saved.over) { G.P = saved.P; G.myTurn = saved.myTurn; G.opName = saved.opName; G.resumed = true; G.started = true }
  $('#roomCode').textContent = code; $('#mName').textContent = name;
}
function persist() { if (G && G.started && G.code !== 'IA') LS.set('xv_game_' + G.code, { P: G.P, myTurn: G.myTurn, opName: G.opName, over: G.over }) }
const uidGen = () => (G.role[0]) + Math.random().toString(36).slice(2, 9);

/* el entorno que usa el motor de reglas */
const ENV = {
  get P() { return G.P }, get O() { return G.O },
  log(h, cls) { addLog(h, cls === 'sys' ? 'sys' : 'me', true) },
  req(r) { NET.send(Object.assign({ t: 'req' }, r)) },
  ask(q) { return new Promise(res => { const id = ++G.qid; G.waiting[id] = res; NET.send({ t: 'ask', qid: id, q }); setTimeout(() => { if (G.waiting[id]) { delete G.waiting[id]; res({}) } }, 60000) }) },
  sync() { sync() },
  pick(title, items, o) { return pickModal(title, items, o) },
  confirm(text) { return confirmModal(text) },
  note(t) { toast(esc(t)) },
  lost(why) { if (G.over) return; G.over = true; NET.send({ t: 'over', why }); sync(); modal(`<h3>Perdiste</h3><p>${esc(why)}</p><p class="hint">¡Buena partida!</p><div class="acts"><button class="main" onclick="closeModal()">Seguir mirando la mesa</button></div>`) }
};

function startGame(iFirst) {
  const P = G.P; const ids = chosenDeck();
  P.deck = shuffle(ids.map(id => ({ u: uidGen(), id }))); P.first = iFirst;
  for (let i = 0; i < 4; i++) P.hand.push(P.deck.shift());
  G.started = true; enterGame();
  addLog(`<b>${esc(iFirst ? P.name : G.opName)}</b> empieza la partida (a cara o cruz).`, 'sys', false);
  addLog('Cada jugador robó 4 cartas. Podés hacer Mulligan una vez antes de jugar tu primera carta.', 'sys', false);
  sync();
  if (iFirst) beginMyTurn(1)
}
function enterGame() { show('game'); render() }
async function beginMyTurn(n) {
  G.myTurn = true; G.attacker = null;
  await XR.beginTurn(ENV, { n, noDraw: n === 1 });
  sync(); toast('¡Es tu turno!')
}
async function endMyTurn() {
  if (!G.myTurn) return;
  await XR.endTurn(ENV); G.myTurn = false; G.attacker = null; sync(); if (!G.P.over) { addLog(`<b>${esc(G.P.name)}</b> termina su turno.`); NET.send({ t: 'pass', n: G.P.turn.n }) }
}
function canMulligan() { const P = G.P; return !P.mull && P.turn.mins === 0 && P.turn.inv === 0 && P.turn.eq === 0 && (P.turn.n === 0 || (G.myTurn && P.turn.n <= 2)) }
function mulligan() {
  if (!canMulligan()) { toast('El Mulligan se hace una sola vez, antes de jugar tu primera carta.'); return }
  const P = G.P; P.deck.push(...P.hand); P.hand = []; shuffle(P.deck); for (let i = 0; i < 4; i++) P.hand.push(P.deck.shift()); P.mull = true;
  addLog(`<b>${esc(P.name)}</b> hace Mulligan: devuelve su mano, baraja y roba 4.`); sync()
}

/* ---------------- mensajes ---------------- */
function onMsg(m) {
  if (!m || m.from === NET.me) return;
  if (m.t === 'ans') { const r = G.waiting[m.qid]; if (r) { delete G.waiting[m.qid]; r(m.a) } return }
  if (m.t === 'state') { G.O = m.pub; G.opName = m.pub.name; $('#oName').textContent = m.pub.name; render(); return }
  if (m.t === 'log') { addLog(m.text, m.cls || 'op', false); return }
  if (m.t === 'chat') { addLog(`<b>${esc(G.opName)}:</b> ${esc(m.text)}`, 'chat op', false); return }
  G.q = G.q.then(() => handle(m)).catch(e => { if (window.XGuia) XGuia.errorAmable(e); else { console.error(e); toast('Error: ' + esc(e.message)) } })
}
async function handle(m) {
  switch (m.t) {
    case 'full': if (!G.started) { clearInterval(NET.helloTimer); setStatus('Esa sala ya tiene dos jugadores.') } break;
    case 'hello':
      G.opName = m.name; $('#oName').textContent = m.name;
      if (NET.bc && !NET.connected) { NET.connected = true; $('#connDot').className = 'dot on'; NET.send({ t: 'hello', name: G.P.name, saved: !!G.resumed }) }
      if (G.role === 'host' && !G.handshake) {
        G.handshake = true;
        if (G.resumed && m.saved) { NET.send({ t: 'resume' }); enterGame(); addLog(`Se retomó la partida con <b>${esc(m.name)}</b>.`, 'sys', false); sync() }
        else { const hostFirst = Math.random() < .5; NET.send({ t: 'start', guestFirst: !hostFirst }); resetFresh(); startGame(hostFirst) }
      } else if (G.started) sync();
      break;
    case 'start': resetFresh(); startGame(m.guestFirst); break;
    case 'resume': if (!G.resumed) { resetFresh() } enterGame(); addLog('Se retomó la partida.', 'sys', false); sync(); break;
    case 'pass': await beginMyTurn(m.n + 1); break;
    case 'req': await XR.applyReq(ENV, m); sync(); break;
    case 'ask': { const a = await XR.answer(ENV, m.q); NET.send({ t: 'ans', qid: m.qid, a }); sync() } break;
    case 'over': if (!G.over) { G.over = true; persist(); render(); modal(`<h3>¡Ganaste!</h3><p>${esc(m.why || G.opName + ' se quedó sin Vida.')}</p><div class="acts"><button class="main" onclick="closeModal()">Seguir mirando la mesa</button></div>`) } break;
  }
}
function resetFresh() { const n = G.P.name; G.P = XR.newPlayer(n); G.resumed = false; G.over = false; G.myTurn = false; LS.del('xv_game_' + G.code) }
function sync() { persist(); NET.send({ t: 'state', pub: XR.pub(G.P, G.O, { myTurn: G.myTurn }) }); render() }
function addLog(html, cls = 'me', send = true) {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html; const L = $('#log'); L.appendChild(d); L.scrollTop = L.scrollHeight;
  if (send) NET.send({ t: 'log', text: html, cls: cls === 'sys' ? 'sys' : 'op' })
}
$('#chatForm').onsubmit = e => { e.preventDefault(); const t = $('#chatIn').value.trim(); if (!t) return; NET.send({ t: 'chat', text: t }); addLog(`<b>${esc(G.P.name)}:</b> ${esc(t)}`, 'chat me', false); $('#chatIn').value = '' };

/* ---------------- ventanas para elegir ---------------- */
function pickModal(title, items, o = {}) {
  return new Promise(res => {
    const min = o.min ?? 1, max = o.max ?? 1; const sel = new Set(); const cards = items.every(it => it.id);
    modal.lock = true;
    modal(`<h3>${esc(title)}</h3>${min !== max || max > 1 ? `<p class="hint">Elegí ${min === max ? min : `entre ${min} y ${max}`}.</p>` : ''}
      ${items.length ? (cards ? `<div class="grid">${items.map((it, i) => `<div class="card" data-i="${i}" data-id="${it.id}"><img src="${IMG(it.id)}"></div>`).join('')}</div>` : `<div class="opts">${items.map((it, i) => `<button class="ghost" data-i="${i}">${esc(it.label)}</button>`).join('')}</div>`) : '<p class="hint">No hay opciones válidas.</p>'}
      <div class="acts">${o.optional !== false || !items.length ? '<button class="ghost" id="pkNo">Cancelar</button>' : ''}${cards || max > 1 ? '<button class="main" id="pkOk" disabled>Listo</button>' : ''}</div>`, b => {
      const done = v => { modal.lock = false; closeModal(); res(v) };
      const upd = () => { const ok = b.querySelector('#pkOk'); if (ok) ok.disabled = sel.size < min || sel.size > max };
      b.querySelectorAll('[data-i]').forEach(el => {
        el.onmouseenter = () => el.dataset.id && zoom(el.dataset.id);
        el.onclick = () => {
          const i = +el.dataset.i; if (!cards && max === 1) { done([items[i]]); return }
          if (sel.has(i)) sel.delete(i); else { if (max === 1) sel.clear(); if (sel.size < max) sel.add(i) }
          b.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('sel', sel.has(+x.dataset.i))); upd()
        }
      });
      const no = b.querySelector('#pkNo'); if (no) no.onclick = () => done(null);
      const ok = b.querySelector('#pkOk'); if (ok) ok.onclick = () => done([...sel].map(i => items[i]));
      if (!items.length && !no) setTimeout(() => done(null), 50)
    })
  })
}
function confirmModal(text) {
  return new Promise(res => {
    modal.lock = true;
    modal(`<h3>Efecto</h3><p style="white-space:pre-line">${esc(text)}</p><div class="acts"><button class="ghost" id="cfNo">No</button><button class="main" id="cfOk">Sí</button></div>`, b => {
      b.querySelector('#cfNo').onclick = () => { modal.lock = false; closeModal(); res(false) };
      b.querySelector('#cfOk').onclick = () => { modal.lock = false; closeModal(); res(true) };
    })
  })
}
function numModal(title, def = 1) {
  return new Promise(res => {
    modal(`<h3>${esc(title)}</h3><div class="numrow"><input id="nmV" type="number" min="0" value="${def}"></div><div class="acts"><button class="ghost" id="nmNo">Cancelar</button><button class="main" id="nmOk">Aceptar</button></div>`, b => {
      b.querySelector('#nmNo').onclick = () => { closeModal(); res(null) };
      b.querySelector('#nmOk').onclick = () => { const v = parseInt($('#nmV').value) || 0; closeModal(); res(v) };
    })
  })
}

/* ---------------- acciones del jugador ---------------- */
let busy = false;
async function act(fn) { if (busy) { toast('Esperá a que termine la acción anterior.'); return } busy = true; try { await fn() } catch (e) { if (window.XGuia) XGuia.errorAmable(e); else { console.error(e); toast('Error: ' + esc(e.message)) } } finally { busy = false; sync() } }

function payModal(c) {
  const P = G.P, k = CB(c.id); const cost = XR.costOf(P, G.O, k); const avail = P.mins.filter(x => !x.tap);
  const best = XR.bestPay(P, k, cost); const sel = new Set(best ? best.sel.map(x => x.u) : []);
  return new Promise(res => {
    const draw = b => {
      const s = avail.filter(x => sel.has(x.u)); const r = XR.payInfo(P, s, k);
      b.querySelector('.pay').innerHTML = `<span>Coste <span class="big">${cost}</span>${cost !== (k.c || 0) ? ` <small class="hint">(original ${k.c})</small>` : ''}</span><span>Pagás <span class="big ${r.tot >= cost ? 'ok' : 'no'}">${r.tot}</span></span>${k.af.length ? (r.res ? '<span class="res">✦ Resuena: se activa su línea (Resonancia)</span>' : '<span class="hint">Sin Mineral de su afinidad: no resuena</span>') : ''}${r.tot > cost ? `<span class="hint">Se pierden ${r.tot - cost}</span>` : ''}`;
      b.querySelectorAll('.grid .card').forEach(el => el.classList.toggle('sel', sel.has(el.dataset.u)));
      b.querySelector('#payOk').disabled = r.tot < cost
    };
    modal.lock = true;
    modal(`<h3>${k.t === 'U' ? 'Jugar' : 'Invocar'} ${esc(k.n)}</h3><p class="hint">Tocá los Minerales que vas a Agotar. El juego ya eligió la combinación con menos sobrante${k.af.length ? ' que resuena' : ''}.</p>
      <div class="grid">${avail.map(x => `<div class="card" data-u="${x.u}" data-id="${x.id}"><img src="${IMG(x.id)}"><span class="mv">${XR.minVal(P, x)}</span></div>`).join('')}</div>
      <div class="pay"></div><div class="acts"><button class="ghost" id="payNo">Cancelar</button><button class="main" id="payOk">${k.t === 'U' ? 'Jugar' : 'Invocar'}</button></div>`, b => {
      b.querySelectorAll('.grid .card').forEach(el => { el.onclick = () => { const u = el.dataset.u; sel.has(u) ? sel.delete(u) : sel.add(u); draw(b) }; el.onmouseenter = () => zoom(el.dataset.id) });
      draw(b);
      b.querySelector('#payNo').onclick = () => { modal.lock = false; closeModal(); res(null) };
      b.querySelector('#payOk').onclick = () => { modal.lock = false; closeModal(); res(avail.filter(x => sel.has(x.u))) };
    })
  })
}
async function doInvoke(c) { const why = XR.canInvoke(G.P, G.O, c, G.myTurn); if (why) { toast(esc(why)); return } const sel = await payModal(c); if (!sel) return; await XR.invoke(ENV, c, sel) }
async function doMineral(c) { const why = XR.canMineral(G.P, c, G.myTurn); if (why) { toast(esc(why)); return } await XR.toMineral(ENV, c) }
async function doEquip(c) {
  const P = G.P; const why = XR.canEquip(P, c, null, G.myTurn); if (why) { toast(esc(why)); return }
  const items = P.field.filter(F => !XR.canEquip(P, c, F, true)).map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F }));
  if (!items.length) { toast('No tenés Personajes que puedan Equipar este Objeto.'); return }
  const r = await pickModal(`¿A quién le Equipás ${CB(c.id).n}?`, items, { min: 1, max: 1 }); if (!r) return; await XR.equip(ENV, c, r[0].ref)
}
function startAttack(F) {
  const opt = XR.attackOptions(G.P, G.O, F); if (opt.why) { toast(esc(opt.why)); return }
  if (!opt.targets.length) { toast('No hay objetivos que se puedan atacar.'); return }
  G.attacker = { F, opt }; render();
  const life = opt.targets.find(t => t.kind === 'life');
  $('#phaseHint').innerHTML = `Elegí el objetivo${life ? ` · <button class="mini" id="atLife">${life.direct ? 'Atacar directo a la Vida' : 'Atacar la Vida'}</button>` : ''} <button class="mini" id="atCancel">Cancelar</button>`;
  if (life) $('#atLife').onclick = e => { e.stopPropagation(); confirmAttack(life) };
  $('#atCancel').onclick = e => { e.stopPropagation(); G.attacker = null; render() };
}
function confirmAttack(tg) {
  const F = G.attacker.F; const { A, D, notes } = XR.combatNumbers(G.P, G.O, F, tg); let html, verdict;
  if (tg.kind === 'life') { html = `<div class="fight"><img src="${IMG(F.id)}"><div class="vs">${A}<small>de daño directo a la Vida</small></div></div>`; verdict = `${G.opName} pierde ${A} de Vida.` }
  else if (tg.kind === 'loc') { html = `<div class="fight"><img src="${IMG(F.id)}"><div class="vs">→</div><img src="${IMG(tg.loc.id)}"></div>`; verdict = 'La Ubicación rival se Destruye.' }
  else if (tg.f.fallen) { html = `<div class="fight"><img src="${IMG(F.id)}"><div class="vs">→</div><img src="${IMG(tg.f.id)}"></div>`; verdict = 'El objetivo está Caído: se Destruye, sin riesgo.' }
  else { html = `<div class="fight"><img src="${IMG(F.id)}"><div class="vs">${A}<small>Ataque</small></div><div class="vs">vs</div><div class="vs">${D}<small>Defensa</small></div><img src="${IMG(tg.f.id)}"></div>`; verdict = A > D ? `${CB(tg.f.id).n} queda Caído.` : A < D ? `${CB(F.id).n} queda Caído.` : 'Empate: los dos quedan Caídos.' }
  modal(`<h3>Combate</h3>${html}${notes.length ? `<p class="hint" style="text-align:center">${notes.map(esc).join(' · ')}</p>` : ''}<p class="verdict">${esc(verdict)}</p><p class="hint" style="text-align:center">El defensor puede tener un efecto para esquivar. Los efectos «cuando ataca» se aplican solos.</p><div class="acts"><button class="ghost" id="fC">Cancelar</button><button class="main" id="fOk">Atacar</button></div>`, b => {
    b.querySelector('#fC').onclick = () => closeModal();
    b.querySelector('#fOk').onclick = () => { closeModal(); const Fx = F; G.attacker = null; act(() => XR.attack(ENV, Fx, tg)) }
  })
}
async function runEffect(u) {
  if (!u.ok) { toast(esc(u.why || 'No se puede usar ahora.')); return }
  if (u.auto) { await XR.useEffect(ENV, u); return }
  await toolbox(u)
}
// caja de herramientas para efectos que el juego no aplica solo
function toolbox(u) {
  const P = G.P; const text = u.s.e.text.replace(/^\([^)]*\)\s*/, '');
  const T = [
    ['Rival', [
      ['Destruir un Personaje rival', () => XR.runOps(ENV, [{ op: 'destroyOpp' }], u.s)],
      ['Dejar Caído a un Personaje rival', () => XR.runOps(ENV, [{ op: 'fallOpp' }], u.s)],
      ['Devolver un Personaje rival a la mano', () => XR.runOps(ENV, [{ op: 'bounce', who: 'opp', max: 99 }], u.s)],
      ['Tomar el control de un Personaje rival', async () => { const items = (G.O ? G.O.field : []).map(f => ({ id: f.id, u: f.u, label: CB(f.id).n })); const r = await pickModal('Tomar el control de…', items, { min: 1, max: 1 }); if (!r) return; const back = await confirmModal('¿Solo hasta el final del turno? (Sí = vuelve con su dueño al terminar tu turno)'); NET.send({ t: 'req', act: 'steal', u: r[0].u, back }) }],
      ['Modificar Ataque o Defensa de un Personaje rival', async () => { const items = (G.O ? G.O.field : []).map(f => ({ id: f.id, u: f.u, label: CB(f.id).n })); const r = await pickModal('Elegí el Personaje rival', items, { min: 1, max: 1 }); if (!r) return; const a = await numModal('Cambio de Ataque (por ejemplo -3)', 0); const d = await numModal('Cambio de Defensa (por ejemplo -3)', 0); const perm = await confirmModal('¿Es permanente? (No = hasta el final del turno)'); NET.send({ t: 'req', act: 'mod', u: r[0].u, a: a || 0, d: d || 0, perm, until: G.O.turnN + (G.myTurn ? 0 : 0) }) }],
      ['Destruir la Ubicación rival', () => XR.runOps(ENV, [{ op: 'destroyOppLoc' }], u.s)],
      ['Agotar 1 Mineral rival', () => XR.runOps(ENV, [{ op: 'tapOpp', n: 1 }], u.s)],
      ['El rival Descarta 1 al azar', () => XR.runOps(ENV, [{ op: 'oppDiscard', n: 1 }], u.s)],
      ['El rival pierde Vida', async () => { const n = await numModal('¿Cuánta Vida pierde el rival?', 2); if (n) await XR.runOps(ENV, [{ op: 'oppLife', n: -n }], u.s) }],
    ]],
    ['Propio', [
      ['Ganar Vida', async () => { const n = await numModal('¿Cuánta Vida ganás?', 2); if (n) XR.changeLife(ENV, n) }],
      ['Perder Vida', async () => { const n = await numModal('¿Cuánta Vida perdés?', 2); if (n) XR.changeLife(ENV, -n) }],
      ['Robar 1 carta', () => XR.runOps(ENV, [{ op: 'draw', n: 1 }], u.s)],
      ['Buscar una carta en el mazo', () => XR.runOps(ENV, [{ op: 'search', spec: [{ type: 'P' }, { type: 'O' }, { type: 'U' }] }], u.s)],
      ['Invocar sin coste (mano, mazo o descartes)', () => XR.runOps(ENV, [{ op: 'freeInvoke', from: ['hand', 'deck', 'disc'], spec: {} }], u.s)],
      ['Reanimar un Personaje propio', () => XR.runOps(ENV, [{ op: 'reanimate' }], u.s)],
      ['Dejar Caído a un Personaje propio', async () => { const items = P.field.filter(F => !F.fallen).map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F })); const r = await pickModal('Elegí el Personaje', items, { min: 1, max: 1 }); if (r) await XR.fallOwn(ENV, r[0].ref, 'effect') }],
      ['Destruir un Personaje propio', async () => { const items = P.field.map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F })); const r = await pickModal('Elegí el Personaje', items, { min: 1, max: 1 }); if (r) await XR.destroyOwn(ENV, r[0].ref, 'effect') }],
      ['Devolver un Personaje propio a la mano', async () => { const items = P.field.map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F })); const r = await pickModal('Elegí el Personaje', items, { min: 1, max: 1 }); if (!r) return; const F = r[0].ref; P.field.splice(P.field.indexOf(F), 1); F.eq.forEach(o => P.disc.push(o)); P.hand.push({ u: F.u, id: F.id }); ENV.log(`${CBn(F.id)} vuelve a la mano de <b>${esc(P.name)}</b>.`) }],
      ['Modificar Ataque o Defensa de un Personaje propio', async () => { const items = P.field.map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F })); const r = await pickModal('Elegí el Personaje', items, { min: 1, max: 1 }); if (!r) return; const a = await numModal('Cambio de Ataque', 0); const d = await numModal('Cambio de Defensa', 0); const perm = await confirmModal('¿Es permanente? (No = hasta el final del turno)'); r[0].ref.tmp.push({ a: a || 0, d: d || 0, until: perm ? 1e9 : P.turn.n }); ENV.log(`${CBn(r[0].id)} recibe ${a ? (a > 0 ? '+' : '') + a + ' de Ataque' : ''}${a && d ? ' y ' : ''}${d ? (d > 0 ? '+' : '') + d + ' de Defensa' : ''}.`) }],
      ['Un Personaje propio puede atacar este turno', async () => { const items = P.field.filter(F => !F.fallen).map(F => ({ id: F.id, u: F.u, label: CB(F.id).n, ref: F })); const r = await pickModal('Elegí el Personaje', items, { min: 1, max: 1 }); if (r) { r[0].ref.rush = true; r[0].ref.atks = Math.max(0, r[0].ref.atks - 1); ENV.log(`${CBn(r[0].id)} puede atacar este turno.`) } }],
      ['Recargar 1 Mineral', () => XR.runOps(ENV, [{ op: 'recharge', n: 1 }], u.s)],
      ['Descartar 1 carta de la mano', async () => { const items = P.hand.map(c => ({ id: c.id, u: c.u, label: CB(c.id).n })); const r = await pickModal('Elegí la carta', items, { min: 1, max: 1 }); if (!r) return; P.disc.push(P.hand.splice(P.hand.findIndex(x => x.u === r[0].u), 1)[0]); ENV.log(`<b>${esc(P.name)}</b> Descarta ${CBn(r[0].id)}.`) }],
      ['Poner una carta de los descartes en Minerales', async () => { const items = P.disc.map(c => ({ id: c.id, u: c.u, label: CB(c.id).n })); const r = await pickModal('Elegí la carta', items, { min: 1, max: 1 }); if (!r) return; const c = P.disc.splice(P.disc.findIndex(x => x.u === r[0].u), 1)[0]; P.mins.push({ u: c.u, id: c.id, tap: false }); ENV.log(`<b>${esc(P.name)}</b> pone ${CBn(c.id)} en su Zona de minerales.`) }],
    ]]
  ];
  return new Promise(res => {
    const draw = () => modal(`<h3>Efecto de ${esc(u.s.card.n)}</h3><p class="fxq">${esc(text)}</p><p class="hint">Este efecto no se aplica solo. Usá las herramientas que pide el texto y tocá «Listo».</p>
      ${T.map(([h, ops], gi) => `<h4 class="tbh">${h}</h4><div class="opts">${ops.map((o, i) => `<button class="ghost sm" data-g="${gi}" data-i="${i}">${esc(o[0])}</button>`).join('')}</div>`).join('')}
      <div class="acts"><button class="ghost" id="tbNo">Cancelar</button><button class="main" id="tbOk">Listo</button></div>`, b => {
      b.querySelectorAll('[data-g]').forEach(el => el.onclick = async () => { const f = T[+el.dataset.g][1][+el.dataset.i][1]; await f(); sync(); draw() });
      b.querySelector('#tbNo').onclick = () => { closeModal(); res(false) };
      b.querySelector('#tbOk').onclick = () => { if (u.once) XR.markUsed(P, u.key, u.once); ENV.log(`<b>${esc(P.name)}</b> aplica el efecto de ${CBn(u.s.card.id)}.`); closeModal(); res(true) };
    });
    draw()
  })
}
const CBn = id => `<b>${esc(CB(id).n)}</b>`;
function effectsOf(filter) { return XR.usable(G.P, G.O, G.myTurn).filter(filter) }
function effectItems(list) {
  return list.map(u => [`${u.auto ? '⚡' : '✋'} ${u.s.card.n}: ${shortFx(u.s.e.text)}`, () => act(() => runEffect(u)), u.ok ? '' : 'off', u.ok ? '' : u.why])
}
const shortFx = t => { const s = t.replace(/^\([^)]*\)\s*/, ''); return s.length > 70 ? s.slice(0, 68) + '…' : s };
function allEffects() {
  const list = effectsOf(() => true);
  if (!list.length) { toast('No tenés efectos para usar ahora.'); return }
  modal(`<h3>Tus efectos</h3><p class="hint">Tocá un efecto para usarlo. Los grises no se pueden usar ahora.</p><div class="fxlist">${list.map((u, i) => `<button class="ghost fxb ${u.ok ? '' : 'off'}" data-i="${i}"><b>${esc(u.s.card.n)}</b> ${u.auto ? '⚡' : '✋'}<span>${esc(u.s.e.text.replace(/^\([^)]*\)\s*/, ''))}</span>${u.ok ? '' : `<em>${esc(u.why)}</em>`}</button>`).join('')}</div><div class="acts"><button class="main" onclick="closeModal()">Cerrar</button></div>`, b => {
    b.querySelectorAll('.fxb').forEach(el => el.onclick = () => { const u = list[+el.dataset.i]; closeModal(); act(() => runEffect(u)) })
  })
}

/* ---------------- dibujo de la mesa ---------------- */
const PH = { main: 'Minerales e Invocación', combat: 'Combate', end: 'Final' };
function render() {
  if (!G || !G.started) return;
  const P = G.P, O = G.O; const st = XR.stats(P, O);
  $('#mName').textContent = P.name; $('#mLife').textContent = P.life;
  $('#mMinTotal').textContent = `${P.mins.filter(x => !x.tap).reduce((a, x) => a + XR.minVal(P, x), 0)} disponible · ${P.turn.mins}/${XR.mineralLimit(P)} este turno`;
  $('.midline').classList.toggle('myturn', G.myTurn);
  $('#turnInfo').textContent = G.over ? 'Partida terminada' : (G.myTurn ? `Tu turno · ${P.turn.n} · ${PH[P.turn.phase] || ''}` : `Turno de ${G.opName}${O ? ' · ' + O.turnN : ''}`);
  if (!G.attacker) $('#phaseHint').innerHTML = '';
  $('#btnEnd').disabled = !G.myTurn || G.over; $('#btnCombat').disabled = !G.myTurn || P.turn.phase !== 'main' || G.over;
  $('#btnMull').classList.toggle('hidden', !canMulligan());
  $('#mField').innerHTML = P.field.map(F => fieldCard(F, true, st.get(F.u))).join('') + ghosts(5 - P.field.length);
  $('#mLoc').innerHTML = P.loc ? `<div class="card" data-u="${P.loc.u}" data-id="${P.loc.id}" data-z="loc"><img src="${IMG(P.loc.id)}"></div>` : ghosts(1);
  $('#mMins').innerHTML = P.mins.map(x => `<div class="card min ${x.tap ? 'tap' : ''}" data-u="${x.u}" data-id="${x.id}" data-z="mins"><img src="${IMG(x.id)}"><span class="mv">${XR.minVal(P, x)}</span></div>`).join('');
  $('#mDeck').innerHTML = `<div class="card back-stack" data-z="deck"><img src="${BACK}"><span class="num">${P.deck.length}</span></div>`;
  $('#mDisc').innerHTML = P.disc.length ? `<div class="card back-stack" data-z="disc" data-id="${P.disc[P.disc.length - 1].id}"><img src="${IMG(P.disc[P.disc.length - 1].id)}"><span class="num">${P.disc.length}</span></div>` : ghosts(1);
  $('#mHand').innerHTML = P.hand.map(c => { const k = CB(c.id); const playable = G.myTurn && ((k.t !== 'O' && !XR.canInvoke(P, O, c, true)) || (k.t === 'O' && !XR.canEquip(P, c, null, true) && P.field.some(F => !XR.canEquip(P, c, F, true))) || !XR.canMineral(P, c, true)); return `<div class="card ${playable ? 'play' : ''}" data-u="${c.u}" data-id="${c.id}" data-z="hand"><img src="${IMG(c.id)}"></div>` }).join('');
  const nfx = G.myTurn ? effectsOf(u => u.ok && u.auto).length : 0; $('#btnFx').textContent = `Efectos${nfx ? ' (' + nfx + ')' : ''}`;
  if (O) {
    $('#oName').textContent = O.name; $('#oLife').textContent = O.life; $('#oHand').textContent = `Mano ${O.hand}`; $('#oDeck').textContent = `Mazo ${O.deck}`; $('#oMin').textContent = `Mineral disponible ${O.avail}`;
    const tgU = new Set(G.attacker ? G.attacker.opt.targets.filter(t => t.kind === 'pers').map(t => t.f.u) : []);
    const locT = G.attacker && G.attacker.opt.targets.some(t => t.kind === 'loc');
    $('#oField').innerHTML = O.field.map(f => fieldCard(f, false, f, tgU.has(f.u))).join('') + ghosts(5 - O.field.length);
    $('#oLoc').innerHTML = O.loc ? `<div class="card ${locT ? 'target' : ''}" data-u="${O.loc.u}" data-id="${O.loc.id}" data-z="oloc"><img src="${IMG(O.loc.id)}"></div>` : ghosts(1);
    $('#oMins').innerHTML = O.mins.map(x => `<div class="card min ${x.tap ? 'tap' : ''}" data-id="${x.id}" data-z="omins"><img src="${IMG(x.id)}"></div>`).join('');
    $('#oDisc').innerHTML = O.disc.length ? `<div class="card back-stack" data-z="odisc" data-id="${O.disc[O.disc.length - 1]}"><img src="${IMG(O.disc[O.disc.length - 1])}"><span class="num">${O.disc.length}</span></div>` : ghosts(1);
  }
  if (window.XGuia) XGuia.render();   // ayuda para principiantes (solo lee el estado)
}
function ghosts(n) { return Array.from({ length: Math.max(0, n) }, () => '<div class="ghostslot"></div>').join('') }
function fieldCard(F, mine, s, target) {
  const k = CB(F.id); const eqs = mine ? F.eq.map(o => o.id) : (F.eq || []);
  const A = s ? s.A : k.a, D = s ? s.D : k.d; const ca = A > (k.a || 0) ? 'up' : A < (k.a || 0) ? 'dn' : '', cd = D > (k.d || 0) ? 'up' : D < (k.d || 0) ? 'dn' : '';
  const cls = [F.fallen ? 'fallen' : '', mine && G.attacker && G.attacker.F.u === F.u ? 'att' : '', target ? 'target' : '', F.stolen ? 'stolen' : ''].join(' ');
  return `<div class="card ${cls}" data-u="${F.u}" data-id="${F.id}" data-z="${mine ? 'field' : 'ofield'}"><img src="${IMG(F.id)}">${eqs.map((id, i) => `<img class="eq" style="top:${-6 + i * 22}%" src="${IMG(id)}" data-eq="${id}">`).join('')}<div class="stat"><span class="${ca}">${A}</span><span class="${cd}">${D}</span></div>${(s && s.noAtk) || F.noAtk ? '<span class="shield" title="No puede ser atacado">🛡</span>' : ''}</div>`
}

/* clics en la mesa */
$('#game').addEventListener('mouseover', e => { const el = e.target.closest('[data-id]'); if (!el) return; const eq = e.target.closest('[data-eq]'); zoom(eq ? eq.dataset.eq : el.dataset.id) });
$('#game').addEventListener('click', e => {
  const el = e.target.closest('.card'); if (!el || !G || !G.started) return;
  const z = el.dataset.z, u = el.dataset.u, id = +el.dataset.id; if (id) zoom(id);
  const P = G.P;
  if (G.attacker && (z === 'ofield' || z === 'oloc')) {
    e.stopPropagation();
    const tg = G.attacker.opt.targets.find(t => (t.kind === 'pers' && t.f.u === u) || (t.kind === 'loc' && t.loc.u === u));
    if (!tg) { toast(z === 'oloc' ? 'Solo podés atacar la Ubicación si el rival no tiene Personajes En pie.' : 'Ese Personaje no puede ser atacado.'); return }
    confirmAttack(tg); return
  }
  if (G.over) return;
  const k = CB(id);
  if (z === 'hand') {
    const c = P.hand.find(x => x.u === u); const wI = XR.canInvoke(P, G.O, c, G.myTurn), wM = XR.canMineral(P, c, G.myTurn), wE = XR.canEquip(P, c, null, G.myTurn);
    menu(e, k.n, [
      ['🔍 Ver carta grande', () => XGuia.verCarta(id)],
      k.t !== 'O' && [k.t === 'U' ? `Jugar Ubicación (coste ${XR.costOf(P, G.O, k)})` : `Invocar (coste ${XR.costOf(P, G.O, k)})`, () => act(() => doInvoke(c)), wI ? 'off' : '', wI],
      ((k.t === 'P' && k.cl === 'Con efecto') || k.t === 'U') && [`Bajar a Minerales (+${k.m})`, () => act(() => doMineral(c)), wM ? 'off' : '', wM],
      k.t === 'O' && ['Equipar a un Personaje', () => act(() => doEquip(c)), wE ? 'off' : '', wE],
    ]);
  } else if (z === 'field') {
    const F = P.field.find(x => x.u === u); const opt = XR.attackOptions(P, G.O, F);
    const fx = effectsOf(x => x.s.F === F);
    menu(e, k.n, [[`⚔ Atacar`, () => startAttack(F), opt.why ? 'off' : '', opt.why], ...(fx.length ? ['-'] : []), ...effectItems(fx), '-', ['🔍 Ver carta grande', () => XGuia.verCarta(id)]]);
  } else if (z === 'loc') {
    const fx = effectsOf(x => x.s.src === 'loc'); menu(e, k.n, [...(fx.length ? effectItems(fx) : [['Sin efectos para usar', () => { }, 'off', '']]), ['🔍 Ver carta grande', () => XGuia.verCarta(id)]]);
  } else if (z === 'mins') {
    const fx = effectsOf(x => x.s.src === 'mins' && x.s.entry.u === u); menu(e, k.n, [...(fx.length ? effectItems(fx) : [['Sin efectos para usar', () => { }, 'off', '']]), ['🔍 Ver carta grande', () => XGuia.verCarta(id)]]);
  } else if (z === 'disc') viewPile('Tus descartes', P.disc.map(c => c.id).reverse(), effectsOf(x => x.s.src === 'disc'));
  else if (z === 'odisc') viewPile(`Descartes de ${G.opName}`, [...G.O.disc].reverse(), []);
  else if (z === 'deck') toast(`Tu mazo tiene ${P.deck.length} cartas. Solo se Roba al empezar el turno o por un efecto.`);
});
function viewPile(title, ids, fx) {
  modal(`<h3>${esc(title)}</h3>${fx.length ? `<div class="fxlist">${fx.map((u, i) => `<button class="ghost fxb ${u.ok ? '' : 'off'}" data-i="${i}"><b>${esc(u.s.card.n)}</b><span>${esc(u.s.e.text.replace(/^\([^)]*\)\s*/, ''))}</span>${u.ok ? '' : `<em>${esc(u.why)}</em>`}</button>`).join('')}</div>` : ''}<div class="grid">${ids.map(i => cardImg(i)).join('') || '<p class="hint">No hay cartas.</p>'}</div><div class="acts"><button class="main" onclick="closeModal()">Cerrar</button></div>`, b => {
    b.querySelectorAll('.grid .card').forEach(el => el.onmouseenter = () => zoom(el.dataset.id));
    b.querySelectorAll('.fxb').forEach(el => el.onclick = () => { const u = fx[+el.dataset.i]; closeModal(); act(() => runEffect(u)) })
  })
}
$('#btnEnd').onclick = () => act(endMyTurn);
$('#btnCombat').onclick = () => { if (!G.myTurn) return; G.P.turn.phase = 'combat'; addLog(`<b>${esc(G.P.name)}</b> pasa a la fase de Combate.`); sync() };
$('#btnFx').onclick = allEffects;
$('#btnMull').onclick = mulligan;
$('#btnLeave').onclick = () => modal(`<h3>¿Salir de la partida?</h3><p class="hint">${G.code === 'IA' ? 'La partida contra la IA no se guarda.' : 'La partida queda guardada en este navegador: si volvés a entrar con el mismo código y el mismo nombre, sigue donde quedó.'}</p><div class="acts"><button class="ghost" onclick="closeModal()">Seguir jugando</button>${G.code === 'IA' ? '' : '<button class="ghost danger" id="lvDel">Salir y borrar la partida</button>'}<button class="main" id="lvOk">Salir</button></div>`, b => {
  b.querySelector('#lvOk').onclick = () => { persist(); NET.close(); closeModal(); show('lobby'); setStatus('') };
  const d = b.querySelector('#lvDel'); if (d) d.onclick = () => { LS.del('xv_game_' + G.code); NET.close(); closeModal(); show('lobby'); setStatus('') };
});
$('#lnkRules').onclick = e => { e.preventDefault(); modal(`<h3>Cómo se juega en la mesa</h3>
<p><b>Reglas estrictas:</b> el juego solo deja hacer lo que permite el reglamento. Las cartas que podés jugar se ven resaltadas en tu mano.</p><br>
<p><b>Tu turno:</b> al empezar se Reaniman tus Caídos, se Recargan tus Minerales y robás 1. En la fase de <b>Minerales e Invocación</b> bajás hasta 2 cartas a Minerales, Invocás pagando el Coste (el juego elige los Minerales y te avisa si resuena) y Equipás 1 Objeto. Después, en <b>Combate</b>, cada Personaje ataca 1 vez, incluso el turno en que lo Invocás (en el primer turno de cada jugador nadie ataca). Al terminar, mano máxima 6.</p><br>
<p><b>Efectos:</b> todos los efectos de las 220 cartas se aplican solos. Los de «Al Invocar», inicio de turno, Resonancia, «cuando ataca» o «cuando deja Caído», los bonos y las protecciones funcionan sin que hagas nada (si son opcionales, el juego te pregunta). Los de «Una vez por turno» o «Una vez por partida» se usan desde el menú de la carta o el botón <b>Efectos</b>, y el juego controla que no los repitas. Algunas cartas tienen efectos en la <b>Zona de minerales</b>: tocalas ahí para usarlos (se Agotan, así que ese Mineral ya no paga ese turno).</p><br>
<p><b>Combate:</b> Ataque contra Defensa (con todos los bonos). El que pierde queda Caído; empate, los dos. Atacar a un Caído lo Destruye. Si el rival no tiene Personajes En pie, atacás su Vida o su Ubicación.</p>
<div class="acts"><button class="main" onclick="closeModal()">Entendido</button></div>`) };

/* ---------------- jugar contra la IA ---------------- */
function playAI() {
  const name = checkName(); if (!name) return;
  if (!CARDS.length) { toast('Todavía se están cargando las cartas.'); return }
  NET.close(); LS.del('xv_game_IA');
  prepare(name, 'IA', 'host'); G.resumed = false; G.P = XR.newPlayer(name);
  NET.bot = new XBot.Bot('Kotar (IA)', m => setTimeout(() => onMsg(Object.assign(m, { from: 'bot' })), 0));
  NET.connected = true; $('#connDot').className = 'dot on'; $('#roomCode').textContent = 'contra la IA';
  NET.send({ t: 'hello', name, saved: false });
}
$('#btnAI').onclick = playAI;

/* ---------------- arranque ---------------- */
fetch('data/cards.json?v=46').then(r => r.json()).then(data => {
  CARDS = data; CARDS.forEach(c => BY[c.id] = c); XE.init(CARDS);
  $('#inName').value = LS.get('xv_name', '');
  const q = new URLSearchParams(location.search).get('sala'); if (q) $('#inCode').value = q.toUpperCase();
  fillDeckSelect();
}).catch(e => { console.error(e); toast('No se pudieron cargar las cartas. Abrí el juego desde la web (no como archivo suelto).', 8000) });
