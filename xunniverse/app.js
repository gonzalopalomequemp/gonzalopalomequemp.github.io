'use strict';
/* =========================================================
   Xunniverse · mesa virtual online (etapa 1)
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
    const b = document.createElement('button'); b.textContent = it[0]; if (it[2]) b.className = it[2];
    b.onclick = e => { e.stopPropagation(); closeMenu(); it[1]() }; m.appendChild(b)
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
  peer: null, conn: null, bc: null, me: Math.random().toString(36).slice(2), connected: false,
  send(m) { m.from = this.me; if (this.bot) { const b = this.bot, c = JSON.parse(JSON.stringify(m)); setTimeout(() => b.onMsg(c), 0); return } try { if (this.bc) this.bc.postMessage(m); else if (this.conn && this.conn.open) this.conn.send(m) } catch (e) { console.warn(e) } },
  close() { try { this.conn && this.conn.close() } catch (e) { } try { this.peer && this.peer.destroy() } catch (e) { } try { this.bc && this.bc.close() } catch (e) { } if (this.bot) this.bot.stop(); this.peer = this.conn = this.bc = this.bot = null; this.connected = false }
};
const LOCAL = new URLSearchParams(location.search).has('local');   // prueba en dos pestañas del mismo navegador
const PEER_OPTS = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
function setStatus(h) { $('#lobbyStatus').innerHTML = h }
function newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s }
function checkName() { const n = $('#inName').value.trim(); if (!n) { toast('Escribí tu nombre.'); $('#inName').focus(); return null } LS.set('xv_name', n); return n }

function createRoom() {
  const name = checkName(); if (!name) return; const code = newCode(); prepare(name, code, 'host');
  if (LOCAL) { NET.bc = new BroadcastChannel('xv-' + code); NET.bc.onmessage = e => onMsg(e.data); setStatus(`Sala creada. Pasale este código a tu rival:<b>${code}</b>`); return }
  setStatus('Creando la sala…');
  NET.peer = new Peer('xunniverse-' + code.toLowerCase(), PEER_OPTS);
  NET.peer.on('open', () => setStatus(`Sala creada. Pasale este código a tu rival:<b>${code}</b><span class="hint">Esperando que se una…</span>`));
  NET.peer.on('connection', c => { if (NET.conn && NET.conn.open) { c.close(); return } wire(c) });
  NET.peer.on('error', e => { setStatus('No se pudo crear la sala: ' + esc(e.type) + '. Probá de nuevo.'); console.warn(e) });
  NET.peer.on('disconnected', () => { try { NET.peer.reconnect() } catch (e) { } });
}
function joinRoom() {
  const name = checkName(); if (!name) return; const code = $('#inCode').value.trim().toUpperCase(); if (code.length < 4) { toast('Escribí el código de la sala.'); return }
  prepare(name, code, 'guest');
  if (LOCAL) { NET.bc = new BroadcastChannel('xv-' + code); NET.bc.onmessage = e => onMsg(e.data); onConnected(); return }
  setStatus('Conectando…');
  NET.peer = new Peer(PEER_OPTS);
  NET.peer.on('open', () => wire(NET.peer.connect('xunniverse-' + code.toLowerCase(), { reliable: true })));
  NET.peer.on('error', e => { setStatus(e.type === 'peer-unavailable' ? 'No existe una sala con ese código (o ya se cerró).' : 'Error de conexión: ' + esc(e.type)); console.warn(e) });
}
function wire(c) { NET.conn = c; c.on('open', onConnected); c.on('data', onMsg); c.on('close', onDisconnected); c.on('error', e => console.warn(e)) }
function onConnected() { NET.connected = true; $('#connDot').className = 'dot on'; NET.send({ t: 'hello', name: G.me.name, saved: !!G.resumed, turnN: G.turnN }) }
function onDisconnected() { NET.connected = false; $('#connDot').className = 'dot off'; addLog('Se cortó la conexión con el rival. Si vuelve a entrar con el mismo código, la partida sigue donde quedó.', 'sys', false) }
$('#btnCreate').onclick = createRoom;
$('#btnJoin').onclick = joinRoom;
$('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom() });

/* ---------------- estado de la partida ---------------- */
let G;
function blankMe(name) { return { name, life: 60, deck: [], hand: [], field: [], mins: [], loc: null, disc: [] } }
let UID = 0; const uid = () => (G.role[0]) + (++UID) + Math.random().toString(36).slice(2, 5);
function prepare(name, code, role) {
  const saved = LS.get('xv_game_' + code, null);
  G = { code, role, started: false, myTurn: false, turnN: 0, first: false, mull: false, minsTurn: 0, attacked: {}, me: blankMe(name), op: null, opName: 'Rival', resumed: false, over: false };
  if (saved && saved.me && saved.me.name === name) { Object.assign(G, saved, { role, code }); G.resumed = true }
  $('#roomCode').textContent = code; $('#mName').textContent = name;
}
function persist() { if (G && G.started) LS.set('xv_game_' + G.code, { started: G.started, myTurn: G.myTurn, turnN: G.turnN, first: G.first, mull: G.mull, minsTurn: G.minsTurn, attacked: G.attacked, me: G.me, opName: G.opName, over: G.over }) }
function startGame(iFirst) {
  const ids = chosenDeck(); G.me.deck = shuffle(ids.map(id => ({ u: uid(), id })));
  G.started = true; G.first = iFirst; G.myTurn = iFirst; G.turnN = 1; G.mull = false; G.minsTurn = 0; G.attacked = {};
  for (let i = 0; i < 4; i++) drawOne(true);
  enterGame();
  addLog(`<b>${esc(iFirst ? G.me.name : G.opName)}</b> empieza la partida (a cara o cruz).`, 'sys', false);
  addLog('Cada jugador robó 4 cartas. Podés hacer Mulligan una vez antes de tu primer turno.', 'sys', false);
  if (iFirst) addLog('Empezás vos: en tu primer turno no Robás.', 'sys', false);
  sync()
}
function enterGame() { show('game'); render() }

/* ---------------- mensajes ---------------- */
function onMsg(m) {
  if (!m || m.from === NET.me) return;
  switch (m.t) {
    case 'hello':
      G.opName = m.name; $('#oName').textContent = m.name;
      if (NET.bc && !NET.connected) { NET.connected = true; $('#connDot').className = 'dot on'; NET.send({ t: 'hello', name: G.me.name, saved: !!G.resumed, turnN: G.turnN }) }
      if (G.role === 'host' && !G.handshake) {
        G.handshake = true;
        if (G.resumed && m.saved) { NET.send({ t: 'resume' }); enterGame(); addLog(`Se retomó la partida con <b>${esc(m.name)}</b>.`, 'sys', false); sync() }
        else { const hostFirst = Math.random() < .5; NET.send({ t: 'start', guestFirst: !hostFirst }); resetFresh(); startGame(hostFirst) }
      } else if (G.started) { sync() }
      break;
    case 'start': resetFresh(); startGame(m.guestFirst); break;
    case 'resume': if (!G.resumed) { resetFresh(); } enterGame(); addLog('Se retomó la partida.', 'sys', false); sync(); break;
    case 'state': G.op = m.pub; G.opName = m.pub.name; if (!G.myTurn && m.pub.turnN > G.turnN) { G.turnN = m.pub.turnN; persist() } render(); break;
    case 'log': addLog(m.text, m.cls || 'op', false); break;
    case 'chat': addLog(`<b>${esc(G.opName)}:</b> ${esc(m.text)}`, 'chat op', false); break;
    case 'pass': beginMyTurn(); break;
    case 'reveal': zoom(m.id); toast(`${esc(G.opName)} te muestra <b>${esc(BY[m.id].n)}</b>`); break;
    case 'req': applyReq(m); break;
    case 'over': G.over = true; persist(); modal(`<h3>¡Ganaste!</h3><p>${m.why ? esc(m.why) : esc(G.opName) + ' se quedó sin Vida.'}</p><div class="acts"><button class="main" onclick="closeModal()">Seguir mirando la mesa</button></div>`); break;
  }
}
function resetFresh() { const n = G.me.name; G.me = blankMe(n); G.resumed = false; G.over = false; LS.del('xv_game_' + G.code) }
function pub() {
  const m = G.me; return {
    name: m.name, life: m.life, hand: m.hand.length, deck: m.deck.length, disc: m.disc.map(c => c.id),
    field: m.field.map(f => ({ u: f.u, id: f.id, fallen: f.fallen, ma: f.ma || 0, md: f.md || 0, eq: f.eq ? f.eq.id : null })),
    mins: m.mins.map(x => ({ u: x.u, id: x.id, tap: x.tap })), loc: m.loc ? { u: m.loc.u, id: m.loc.id } : null,
    avail: sum(m.mins.filter(x => !x.tap).map(x => BY[x.id].m || 0)), myTurn: G.myTurn, turnN: G.turnN
  }
}
function sync() { persist(); NET.send({ t: 'state', pub: pub() }); render() }
function addLog(html, cls = 'me', send = true) {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html; const L = $('#log'); L.appendChild(d); L.scrollTop = L.scrollHeight;
  if (send) NET.send({ t: 'log', text: html, cls: cls === 'sys' ? 'sys' : 'op' })
}
const ME = () => `<b>${esc(G.me.name)}</b>`;
const CN = id => `<b>${esc(BY[id].n)}</b>`;
$('#chatForm').onsubmit = e => { e.preventDefault(); const t = $('#chatIn').value.trim(); if (!t) return; NET.send({ t: 'chat', text: t }); addLog(`<b>${esc(G.me.name)}:</b> ${esc(t)}`, 'chat me', false); $('#chatIn').value = '' };

/* ---------------- acciones propias ---------------- */
function drawOne(silent) {
  const m = G.me; if (!m.deck.length) { addLog(`${ME()} debe Robar con el mazo vacío: pierde al final de este turno.`, 'sys'); return false }
  m.hand.push(m.deck.shift()); if (!silent) addLog(`${ME()} roba una carta.`); return true
}
function findIn(zone, u) { const i = G.me[zone].findIndex(c => c.u === u); return i }
function takeFrom(zone, u) {
  const m = G.me;
  if (zone === 'loc') { const c = m.loc; m.loc = null; return c }
  const i = m[zone].findIndex(c => c.u === u); if (i < 0) return null; return m[zone].splice(i, 1)[0]
}
function toDiscard(c) { if (!c) return; const m = G.me; if (c.eq) { m.disc.push({ u: c.eq.u, id: c.eq.id }); } m.disc.push({ u: c.u, id: c.id }) }
function placeField(c) { G.me.field.push({ u: c.u, id: c.id, fallen: false, ma: 0, md: 0, eq: null, t: G.turnN }) }
function placeLoc(c) { const m = G.me; if (m.loc) { addLog(`${CN(m.loc.id)} se Destruye: entra una Ubicación nueva.`); m.disc.push(m.loc) } m.loc = { u: c.u, id: c.id } }
function placeMin(c) { G.me.mins.push({ u: c.u, id: c.id, tap: false }) }

function beginMyTurn() {
  const m = G.me; G.myTurn = true; G.turnN++; G.minsTurn = 0; G.attacked = {};
  let re = 0; m.field.forEach(f => { if (f.fallen) { f.fallen = false; re++ } }); m.mins.forEach(x => x.tap = false);
  addLog(`Turno de ${ME()}: Reanima ${re} Caído${re === 1 ? '' : 's'} y Recarga sus Minerales.`);
  drawOne(false); sync(); toast('¡Es tu turno!')
}
function endTurn() {
  if (!G.myTurn) { toast('No es tu turno.'); return }
  const m = G.me;
  if (m.hand.length > 6) { pickModal(`Tenés ${m.hand.length} cartas: descartá ${m.hand.length - 6} para terminar el turno`, m.hand, m.hand.length - 6, sel => { sel.forEach(u => toDiscard(takeFrom('hand', u))); addLog(`${ME()} Descarta ${sel.length} carta${sel.length > 1 ? 's' : ''} por tener más de 6 en la mano.`); endTurn() }); return }
  G.myTurn = false; G.mull = true; m.field.forEach(f => { f.ma = f.ma; });
  addLog(`${ME()} termina su turno.`); NET.send({ t: 'pass' }); sync()
}
function mulligan() {
  if (G.mull || G.turnN > 2 || (G.myTurn && G.first && G.turnN > 1)) { toast('El Mulligan solo se puede hacer una vez, antes de tu primer turno.'); return }
  const m = G.me; m.deck.push(...m.hand); m.hand = []; shuffle(m.deck); for (let i = 0; i < 4; i++) drawOne(true); G.mull = true;
  addLog(`${ME()} hace Mulligan: devuelve su mano, baraja y roba 4.`); sync()
}

/* pago de minerales al Invocar */
function payModal(card, onDone) {
  const m = G.me; const avail = m.mins.filter(x => !x.tap); const cost = card.c || 0; const sel = new Set();
  // preselección: la combinación que alcanza con el menor sobrante, priorizando que resuene
  const vals = avail.map(x => BY[x.id].m || 0), resn = avail.map(x => card.af.length > 0 && BY[x.id].mt.some(c => card.af.includes(c)));
  if (avail.length && avail.length <= 16) {
    let best = null;
    for (let k = 1; k < (1 << avail.length); k++) {
      let t = 0, r = false, n = 0; for (let i = 0; i < avail.length; i++) if (k & (1 << i)) { t += vals[i]; r = r || resn[i]; n++ }
      if (t < cost) continue; const sc = [r ? 0 : 1, t - cost, n];
      if (!best || sc[0] < best.sc[0] || (sc[0] === best.sc[0] && (sc[1] < best.sc[1] || (sc[1] === best.sc[1] && sc[2] < best.sc[2])))) best = { k, sc }
    }
    if (best) avail.forEach((x, i) => { if (best.k & (1 << i)) sel.add(x.u) })
  }
  const draw = b => {
    const tot = sum(avail.filter(x => sel.has(x.u)).map(x => BY[x.id].m || 0));
    const res = card.af.length && avail.some(x => sel.has(x.u) && BY[x.id].mt.some(c => card.af.includes(c)));
    b.querySelector('.pay').innerHTML = `<span>Coste <span class="big">${cost}</span></span><span>Pagás <span class="big ${tot >= cost ? 'ok' : 'no'}">${tot}</span></span>${card.af.length ? (res ? '<span class="res">✦ Resuena: se activa su línea (Resonancia)</span>' : '<span class="hint">Sin Mineral de su afinidad: no resuena</span>') : ''}${tot > cost ? `<span class="hint">Se pierden ${tot - cost}</span>` : ''}`;
    b.querySelectorAll('.grid .card').forEach(el => el.classList.toggle('sel', sel.has(el.dataset.u)));
    b.querySelector('#payOk').disabled = tot < cost; return { tot, res }
  };
  modal(`<h3>Invocar ${esc(card.n)}</h3><p class="hint">Tocá los Minerales que vas a Agotar para pagar.</p>
   <div class="grid">${avail.map(x => `<div class="card" data-u="${x.u}" data-id="${x.id}"><img src="${IMG(x.id)}"></div>`).join('') || '<p class="hint">No tenés Minerales Disponibles.</p>'}</div>
   <div class="pay"></div>
   <div class="acts"><button class="ghost" id="payCancel">Cancelar</button><button class="ghost" id="payFree">Sin pagar (por un efecto)</button><button class="main" id="payOk">Invocar</button></div>`, b => {
    b.querySelectorAll('.grid .card').forEach(el => { el.onclick = () => { const u = el.dataset.u; sel.has(u) ? sel.delete(u) : sel.add(u); draw(b) }; el.onmouseenter = () => zoom(el.dataset.id) });
    draw(b);
    b.querySelector('#payCancel').onclick = closeModal;
    b.querySelector('#payFree').onclick = () => { closeModal(); onDone(0, false, true) };
    b.querySelector('#payOk').onclick = () => { const r = draw(b); avail.forEach(x => { if (sel.has(x.u)) x.tap = true }); closeModal(); onDone(r.tot, r.res, false) };
  })
}
function invoke(u) {
  const m = G.me; const c = m.hand.find(x => x.u === u); const card = BY[c.id];
  if (card.t === 'P' && m.field.length >= 5) { toast('El Campo de batalla ya tiene 5 Personajes.'); return }
  if (!G.myTurn) toast('Ojo: no es tu turno.');
  payModal(card, (paid, res, free) => {
    takeFrom('hand', u);
    if (card.t === 'P') placeField(c); else placeLoc(c);
    addLog(`${ME()} Invoca ${CN(c.id)}${free ? ' sin pagar (por un efecto)' : ` pagando ${paid} de Mineral`}${res ? ' · <span class="res">resuena</span>' : ''}.`); sync()
  })
}
function toMineral(u) {
  const m = G.me; const c = m.hand.find(x => x.u === u); const card = BY[c.id];
  if (G.minsTurn >= 2) toast('Ojo: ya bajaste 2 cartas a Minerales este turno.');
  takeFrom('hand', u); placeMin(c); G.minsTurn++;
  addLog(`${ME()} baja ${CN(c.id)} a su Zona de minerales (+${card.m} ${card.mt.length ? card.mt.join('/').toLowerCase() : 'sin color'}).`); sync()
}
function equip(u) {
  const m = G.me; const targets = m.field.filter(f => !f.eq);
  if (!targets.length) { toast('No tenés Personajes sin Objeto para Equipar.'); return }
  modal(`<h3>¿A quién le Equipás ${esc(BY[m.hand.find(x => x.u === u).id].n)}?</h3><div class="grid">${targets.map(f => `<div class="card" data-u="${f.u}" data-id="${f.id}"><img src="${IMG(f.id)}"></div>`).join('')}</div><div class="acts"><button class="ghost" onclick="closeModal()">Cancelar</button></div>`, b => {
    b.querySelectorAll('.grid .card').forEach(el => el.onclick = () => { const f = m.field.find(x => x.u === el.dataset.u); const c = takeFrom('hand', u); f.eq = { u: c.u, id: c.id }; closeModal(); addLog(`${ME()} Equipa ${CN(c.id)} a ${CN(f.id)}.`); sync() })
  })
}
function pickModal(title, list, need, onOk, extraBtns = '') {
  const sel = new Set();
  modal.lock = true;
  modal(`<h3>${title}</h3><div class="grid">${list.map(c => `<div class="card" data-u="${c.u}" data-id="${c.id}"><img src="${IMG(c.id)}"></div>`).join('')}</div><div class="acts">${extraBtns}<button class="main" id="pkOk" disabled>Listo</button></div>`, b => {
    b.querySelectorAll('.grid .card').forEach(el => { el.onmouseenter = () => zoom(el.dataset.id); el.onclick = () => { const u = el.dataset.u; if (sel.has(u)) sel.delete(u); else if (sel.size < need) sel.add(u); el.classList.toggle('sel', sel.has(u)); b.querySelector('#pkOk').disabled = sel.size !== need } });
    b.querySelector('#pkOk').onclick = () => { modal.lock = false; closeModal(); onOk([...sel]) }
  })
}
/* ver una pila (mazo o descartes) y mover una carta */
function pileModal(title, zone, list, dests) {
  let sel = null;
  modal(`<h3>${title}</h3><p class="hint">Elegí una carta y después a dónde va.</p><div class="grid">${list.map(c => `<div class="card" data-u="${c.u}" data-id="${c.id}"><img src="${IMG(c.id)}" loading="lazy"></div>`).join('') || '<p class="hint">No hay cartas.</p>'}</div>
   <div class="acts">${dests.map((d, i) => `<button class="ghost" data-d="${i}" disabled>${d[0]}</button>`).join('')}<button class="main" onclick="closeModal()">Cerrar</button></div>`, b => {
    b.querySelectorAll('.grid .card').forEach(el => { el.onmouseenter = () => zoom(el.dataset.id); el.onclick = () => { sel = el.dataset.u; zoom(el.dataset.id); b.querySelectorAll('.grid .card').forEach(x => x.classList.toggle('sel', x === el)); b.querySelectorAll('[data-d]').forEach(x => x.disabled = false) } });
    b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { if (!sel) return; const c = takeFrom(zone, sel); closeModal(); dests[+x.dataset.d][1](c); if (zone === 'deck') shuffle(G.me.deck); sync() })
  })
}
const DEST = {
  hand: ['A la mano', c => { G.me.hand.push(c) }],
  field: ['Al Campo', c => { if (BY[c.id].t === 'U') placeLoc(c); else if (BY[c.id].t === 'P') { if (G.me.field.length >= 5) { G.me.hand.push(c); toast('Campo lleno: la carta va a la mano.') } else placeField(c) } else G.me.hand.push(c) }],
  min: ['A Minerales', c => placeMin(c)],
  disc: ['A Descartes', c => G.me.disc.push(c)],
  deckB: ['Al fondo del mazo', c => G.me.deck.push(c)],
};
function searchDeck() {
  addLog(`${ME()} Busca en su mazo.`);
  const list = [...G.me.deck].sort((a, b) => BY[a.id].n.localeCompare(BY[b.id].n));
  pileModal('Buscar en tu mazo (se baraja al terminar)', 'deck', list, [
    ['A la mano', c => { G.me.hand.push(c); addLog(`${ME()} pone ${CN(c.id)} de su mazo en la mano.`) }],
    ['Al Campo', c => { DEST.field[1](c); addLog(`${ME()} pone ${CN(c.id)} de su mazo en juego.`) }],
    ['A Descartes', c => { G.me.disc.push(c); addLog(`${ME()} Descarta ${CN(c.id)} de su mazo.`) }]]);
}
function viewDiscard() {
  pileModal('Tus descartes', 'disc', [...G.me.disc].reverse(), [
    ['A la mano', c => { G.me.hand.push(c); addLog(`${ME()} devuelve ${CN(c.id)} de los descartes a la mano.`) }],
    ['Al Campo', c => { DEST.field[1](c); addLog(`${ME()} pone en juego ${CN(c.id)} desde los descartes.`) }],
    ['Al fondo del mazo', c => { G.me.deck.push(c); addLog(`${ME()} pone ${CN(c.id)} de los descartes al fondo de su mazo.`) }]]);
}
function modStats(onApply, cur, who) {
  modal(`<h3>Modificar Ataque y Defensa</h3><p class="hint">${esc(who)} · usalo para los efectos tipo «+3 de Ataque». Los valores quedan hasta que los cambies.</p>
   <div class="numrow"><span style="width:80px">Ataque</span><input id="mdA" type="number" value="${cur.ma || 0}"></div>
   <div class="numrow"><span style="width:80px">Defensa</span><input id="mdD" type="number" value="${cur.md || 0}"></div>
   <div class="acts"><button class="ghost" onclick="closeModal()">Cancelar</button><button class="ghost" id="mdZ">Quitar todo</button><button class="main" id="mdOk">Aplicar</button></div>`, b => {
    b.querySelector('#mdZ').onclick = () => { closeModal(); onApply(0, 0) };
    b.querySelector('#mdOk').onclick = () => { closeModal(); onApply(parseInt($('#mdA').value) || 0, parseInt($('#mdD').value) || 0) }
  })
}
function lifeModal(mine) {
  modal(`<h3>${mine ? 'Tu Vida' : 'Vida de ' + esc(G.opName)}</h3><div class="numrow"><span>Cantidad</span><input id="lfN" type="number" min="1" value="1"></div>
   <div class="acts"><button class="ghost" onclick="closeModal()">Cancelar</button><button class="ghost" id="lfUp">Ganar Vida</button><button class="main" id="lfDn">${mine ? 'Perder Vida' : 'Hacer daño'}</button></div>`, b => {
    const n = () => Math.max(0, parseInt($('#lfN').value) || 0);
    b.querySelector('#lfUp').onclick = () => { closeModal(); mine ? changeLife(n()) : NET.send({ t: 'req', act: 'life', n: n() }) };
    b.querySelector('#lfDn').onclick = () => { closeModal(); mine ? changeLife(-n()) : NET.send({ t: 'req', act: 'life', n: -n(), by: G.me.name }) };
  })
}
function changeLife(d, why = '') {
  const m = G.me; m.life += d; addLog(`${ME()} ${d < 0 ? 'pierde' : 'gana'} ${Math.abs(d)} de Vida${why} → <b>${m.life}</b>.`);
  if (m.life <= 0 && !G.over) { G.over = true; NET.send({ t: 'over' }); modal(`<h3>Perdiste</h3><p>Tu Vida llegó a 0. ¡Buena partida!</p><div class="acts"><button class="main" onclick="closeModal()">Seguir mirando la mesa</button></div>`) }
  sync()
}

/* pedidos del rival sobre mis cartas */
function applyReq(r) {
  const m = G.me; const f = r.u ? m.field.find(x => x.u === r.u) : null;
  switch (r.act) {
    case 'fall': if (f && !f.fallen) { f.fallen = true; let t = `${CN(f.id)} queda Caído`; if (f.eq) { m.disc.push(f.eq); t += ` y su Objeto ${CN(f.eq.id)} se Destruye`; f.eq = null } addLog(t + '.') } break;
    case 'destroy': if (f) { toDiscard(takeFrom('field', r.u)); addLog(`${CN(f.id)} se Destruye.`) } break;
    case 'raise': if (f) { f.fallen = false; addLog(`${CN(f.id)} se Reanima.`) } break;
    case 'mod': if (f) { f.ma = r.ma; f.md = r.md; addLog(`${CN(f.id)} queda con ${r.ma >= 0 ? '+' : ''}${r.ma} de Ataque y ${r.md >= 0 ? '+' : ''}${r.md} de Defensa.`) } break;
    case 'toHand': if (f) { const c = takeFrom('field', r.u); if (c.eq) m.disc.push(c.eq); m.hand.push({ u: c.u, id: c.id }); addLog(`${CN(c.id)} vuelve a la mano de ${ME()}.`) } break;
    case 'destroyLoc': if (m.loc && m.loc.u === r.u) { addLog(`${CN(m.loc.id)} se Destruye.`); m.disc.push(m.loc); m.loc = null } break;
    case 'destroyMin': { const i = m.mins.findIndex(x => x.u === r.u); if (i >= 0) { const c = m.mins.splice(i, 1)[0]; m.disc.push({ u: c.u, id: c.id }); addLog(`El Mineral ${CN(c.id)} se Destruye.`) } } break;
    case 'tapMin': { const x = m.mins.find(x => x.u === r.u); if (x) { x.tap = true; addLog(`El Mineral ${CN(x.id)} queda Agotado.`) } } break;
    case 'life': return changeLife(r.n, r.n < 0 ? ` (daño de ${esc(G.opName)})` : '');
    case 'discardRandom': if (m.hand.length) { const c = m.hand.splice(Math.floor(Math.random() * m.hand.length), 1)[0]; m.disc.push(c); addLog(`${ME()} Descarta al azar ${CN(c.id)}.`) } break;
  }
  sync()
}

/* combate */
let ATK = null;
function startAttack(u) {
  const f = G.me.field.find(x => x.u === u);
  if (!G.myTurn) { toast('Solo podés atacar en tu turno.'); return }
  if (f.fallen) { toast('Un Personaje Caído no puede atacar.'); return }
  if (G.attacked[u]) toast('Ojo: este Personaje ya atacó este turno.');
  else if (f.t === G.turnN) toast('Ojo: entró este turno (solo ataca si un efecto lo permite).');
  ATK = u; render();
  const op = G.op || { field: [] }; const anyUp = op.field.some(x => !x.fallen);
  $('#phaseHint').innerHTML = `Elegí el objetivo en el campo rival${anyUp ? '' : ' · <button class="mini" id="atLife">Atacar la Vida</button>'} <button class="mini" id="atCancel">Cancelar</button>`;
  if (!anyUp) $('#atLife').onclick = e => { e.stopPropagation(); resolveAttack({ kind: 'life' }) };
  $('#atCancel').onclick = e => { e.stopPropagation(); ATK = null; $('#phaseHint').innerHTML = ''; render() };
}
const atkOf = f => (BY[f.id].a || 0) + (f.ma || 0), defOf = f => (BY[f.id].d || 0) + (f.md || 0);
function resolveAttack(tg) {
  const me = G.me.field.find(x => x.u === ATK); if (!me) return; const A = atkOf(me); let html, apply;
  if (tg.kind === 'life') {
    html = `<div class="fight"><img src="${IMG(me.id)}"><div class="vs">${A}<small>de daño directo a la Vida</small></div></div><p class="verdict">${esc(G.opName)} pierde ${A} de Vida.</p>`;
    apply = () => NET.send({ t: 'req', act: 'life', n: -A })
  } else if (tg.kind === 'loc') {
    html = `<div class="fight"><img src="${IMG(me.id)}"><div class="vs">→</div><img src="${IMG(tg.id)}"></div><p class="verdict">La Ubicación rival se Destruye (el rival no tiene Personajes En pie).</p>`;
    apply = () => NET.send({ t: 'req', act: 'destroyLoc', u: tg.u })
  } else {
    const d = tg.f; const D = defOf(d);
    if (d.fallen) { html = `<div class="fight"><img src="${IMG(me.id)}"><div class="vs">→</div><img src="${IMG(d.id)}"></div><p class="verdict">El objetivo está Caído: se Destruye, sin riesgo.</p>`; apply = () => NET.send({ t: 'req', act: 'destroy', u: d.u }) }
    else {
      const v = A > D ? 'def' : A < D ? 'atk' : 'both';
      html = `<div class="fight"><img src="${IMG(me.id)}"><div class="vs">${A} <small>Ataque</small></div><div class="vs">vs</div><div class="vs">${D} <small>Defensa</small></div><img src="${IMG(d.id)}"></div>
       <p class="verdict">${v === 'def' ? `${esc(BY[d.id].n)} queda Caído.` : v === 'atk' ? `${esc(BY[me.id].n)} queda Caído.` : 'Empate: los dos quedan Caídos.'}</p>`;
      apply = () => {
        if (v !== 'atk') NET.send({ t: 'req', act: 'fall', u: d.u });
        if (v !== 'def') { me.fallen = true; let t = `${CN(me.id)} queda Caído`; if (me.eq) { G.me.disc.push(me.eq); t += ` y su Objeto ${CN(me.eq.id)} se Destruye`; me.eq = null } addLog(t + '.') }
      }
    }
  }
  modal(`<h3>Combate</h3>${html}<p class="hint" style="text-align:center">Si algún efecto cambia el resultado, cancelá y ajustá el Ataque o la Defensa primero.</p><div class="acts"><button class="ghost" id="fC">Cancelar</button><button class="main" id="fOk">Aplicar resultado</button></div>`, b => {
    b.querySelector('#fC').onclick = () => { closeModal() };
    b.querySelector('#fOk').onclick = () => {
      closeModal(); G.attacked[ATK] = true;
      addLog(`${ME()} ataca con ${CN(me.id)} a ${tg.kind === 'life' ? 'la Vida del rival' : tg.kind === 'loc' ? CN(tg.id) : CN(tg.f.id)}.`);
      apply(); ATK = null; $('#phaseHint').innerHTML = ''; sync()
    }
  })
}

/* ---------------- dibujo de la mesa ---------------- */
function render() {
  if (!G || !G.started) return;
  const m = G.me, o = G.op;
  $('#mName').textContent = m.name; $('#mLife').textContent = m.life;
  $('#mMinTotal').textContent = `${sum(m.mins.filter(x => !x.tap).map(x => BY[x.id].m || 0))} disponible`;
  $('.midline').classList.toggle('myturn', G.myTurn);
  $('#turnInfo').textContent = G.over ? 'Partida terminada' : (G.myTurn ? `Tu turno · ${G.turnN}` : `Turno de ${G.opName} · ${G.turnN}`);
  $('#btnEnd').disabled = !G.myTurn; $('#btnMull').classList.toggle('hidden', !!G.mull || G.turnN > 2);
  // mío
  $('#mField').innerHTML = m.field.map(f => fieldCard(f, true)).join('') + ghosts(5 - m.field.length);
  $('#mLoc').innerHTML = m.loc ? `<div class="card" data-u="${m.loc.u}" data-id="${m.loc.id}" data-z="loc"><img src="${IMG(m.loc.id)}"></div>` : ghosts(1);
  $('#mMins').innerHTML = m.mins.map(x => `<div class="card min ${x.tap ? 'tap' : ''}" data-u="${x.u}" data-id="${x.id}" data-z="mins"><img src="${IMG(x.id)}"></div>`).join('');
  $('#mDeck').innerHTML = `<div class="card back-stack" data-z="deck"><img src="${BACK}"><span class="num">${m.deck.length}</span></div>`;
  $('#mDisc').innerHTML = m.disc.length ? `<div class="card back-stack" data-z="disc" data-id="${m.disc[m.disc.length - 1].id}"><img src="${IMG(m.disc[m.disc.length - 1].id)}"><span class="num">${m.disc.length}</span></div>` : ghosts(1);
  $('#mHand').innerHTML = m.hand.map(c => `<div class="card" data-u="${c.u}" data-id="${c.id}" data-z="hand"><img src="${IMG(c.id)}"></div>`).join('');
  // rival
  if (o) {
    $('#oName').textContent = o.name; $('#oLife').textContent = o.life; $('#oHand').textContent = `Mano ${o.hand}`; $('#oDeck').textContent = `Mazo ${o.deck}`; $('#oMin').textContent = `Mineral disponible ${o.avail}`;
    const anyUp = o.field.some(x => !x.fallen);
    $('#oField').innerHTML = o.field.map(f => fieldCard(f, false)).join('') + ghosts(5 - o.field.length);
    $('#oLoc').innerHTML = o.loc ? `<div class="card ${ATK && !anyUp ? 'target' : ''}" data-u="${o.loc.u}" data-id="${o.loc.id}" data-z="oloc"><img src="${IMG(o.loc.id)}"></div>` : ghosts(1);
    $('#oMins').innerHTML = o.mins.map(x => `<div class="card min ${x.tap ? 'tap' : ''}" data-u="${x.u}" data-id="${x.id}" data-z="omins"><img src="${IMG(x.id)}"></div>`).join('');
    $('#oDisc').innerHTML = o.disc.length ? `<div class="card back-stack" data-z="odisc" data-id="${o.disc[o.disc.length - 1]}"><img src="${IMG(o.disc[o.disc.length - 1])}"><span class="num">${o.disc.length}</span></div>` : ghosts(1);
  }
}
function ghosts(n) { return Array.from({ length: Math.max(0, n) }, () => '<div class="ghostslot"></div>').join('') }
function fieldCard(f, mine) {
  const mods = (f.ma || f.md) ? `<div class="mods"><span class="${f.ma >= 0 ? 'p' : 'n'}">${f.ma ? (f.ma > 0 ? '+' : '') + f.ma : ''}</span><span class="${f.md >= 0 ? 'p' : 'n'}">${f.md ? (f.md > 0 ? '+' : '') + f.md : ''}</span></div>` : '';
  const eqId = mine ? (f.eq && f.eq.id) : f.eq;
  const cls = [f.fallen ? 'fallen' : '', mine && ATK === f.u ? 'att' : '', !mine && ATK ? 'target' : ''].join(' ');
  return `<div class="card ${cls}" data-u="${f.u}" data-id="${f.id}" data-z="${mine ? 'field' : 'ofield'}"><img src="${IMG(f.id)}">${eqId ? `<img class="eq" src="${IMG(eqId)}" data-eq="${eqId}">` : ''}${mods}</div>`
}

/* clics en la mesa */
$('#game').addEventListener('mouseover', e => { const el = e.target.closest('[data-id]'); if (!el) return; const eq = e.target.closest('[data-eq]'); zoom(eq ? eq.dataset.eq : el.dataset.id) });
$('#game').addEventListener('click', e => {
  const el = e.target.closest('.card'); if (!el || !G || !G.started) return;
  const z = el.dataset.z, u = el.dataset.u, id = +el.dataset.id; if (id) zoom(id);
  const m = G.me;
  if (ATK && (z === 'ofield' || z === 'oloc')) {
    if (z === 'ofield') { const f = G.op.field.find(x => x.u === u); resolveAttack({ kind: 'pers', f }) }
    else { if (G.op.field.some(x => !x.fallen)) { toast('Solo podés atacar la Ubicación si el rival no tiene Personajes En pie.'); return } resolveAttack({ kind: 'loc', u, id }) }
    e.stopPropagation(); return
  }
  const c = BY[id];
  if (z === 'hand') {
    const isP = c.t === 'P', isU = c.t === 'U', isO = c.t === 'O';
    menu(e, c.n, [
      (isP || isU) && [isU ? 'Jugar Ubicación (pagar coste)' : 'Invocar (pagar coste)', () => invoke(u)],
      ((isP && c.cl === 'Con efecto') || isU) && [`Bajar a Minerales (+${c.m})`, () => toMineral(u)],
      isO && ['Equipar a un Personaje', () => equip(u)],
      '-',
      ['Mostrar al rival', () => { NET.send({ t: 'reveal', id }); addLog(`${ME()} muestra ${CN(id)}.`) }],
      ['Descartar', () => { toDiscard(takeFrom('hand', u)); addLog(`${ME()} Descarta ${CN(id)}.`); sync() }, 'd'],
      ['Al fondo del mazo', () => { m.deck.push(takeFrom('hand', u)); addLog(`${ME()} pone una carta al fondo de su mazo.`); sync() }],
    ]);
  } else if (z === 'field') {
    const f = m.field.find(x => x.u === u);
    menu(e, c.n, [
      !f.fallen && ['⚔ Atacar', () => startAttack(u)],
      [f.fallen ? 'Reanimar (queda En pie)' : 'Dejar Caído', () => { f.fallen = !f.fallen; addLog(`${CN(id)} ${f.fallen ? 'queda Caído' : 'se Reanima'}.`); sync() }],
      ['Modificar Ataque / Defensa', () => modStats((a, d) => { f.ma = a; f.md = d; addLog(`${CN(id)} queda con ${a >= 0 ? '+' : ''}${a} de Ataque y ${d >= 0 ? '+' : ''}${d} de Defensa.`); sync() }, f, c.n)],
      f.eq && [`Quitar ${BY[f.eq.id].n}`, () => { m.disc.push(f.eq); addLog(`${CN(f.eq.id)} se Destruye.`); f.eq = null; sync() }],
      '-',
      ['Volver a la mano', () => { const x = takeFrom('field', u); if (x.eq) m.disc.push(x.eq); m.hand.push({ u: x.u, id: x.id }); addLog(`${CN(id)} vuelve a la mano de ${ME()}.`); sync() }],
      ['Destruir', () => { toDiscard(takeFrom('field', u)); addLog(`${CN(id)} se Destruye.`); sync() }, 'd'],
    ]);
  } else if (z === 'mins') {
    const x = m.mins.find(x => x.u === u);
    menu(e, c.n + ` · ${c.m} de Mineral`, [
      [x.tap ? 'Recargar (Disponible)' : 'Agotar', () => { x.tap = !x.tap; sync() }],
      ['Volver a la mano', () => { m.hand.push(takeFrom('mins', u)); addLog(`${CN(id)} vuelve de los Minerales a la mano.`); sync() }],
      ['Destruir', () => { const y = takeFrom('mins', u); m.disc.push({ u: y.u, id: y.id }); addLog(`El Mineral ${CN(id)} se Destruye.`); sync() }, 'd'],
    ]);
  } else if (z === 'loc') {
    menu(e, c.n, [
      ['Volver a la mano', () => { m.hand.push(takeFrom('loc')); addLog(`${CN(id)} vuelve a la mano.`); sync() }],
      ['Destruir', () => { m.disc.push(takeFrom('loc')); addLog(`${CN(id)} se Destruye.`); sync() }, 'd'],
    ]);
  } else if (z === 'deck') {
    menu(e, `Mazo · ${m.deck.length} cartas`, [
      ['Robar 1', () => { drawOne(false); sync() }],
      ['Buscar una carta', searchDeck],
      ['Ver las 3 de arriba', () => { const top = m.deck.slice(0, 3); addLog(`${ME()} mira las 3 cartas de arriba de su mazo.`); modal(`<h3>Arriba de tu mazo</h3><div class="grid">${top.map(c => cardImg(c.id)).join('')}</div><div class="acts"><button class="ghost" id="tpSh">Barajar</button><button class="main" onclick="closeModal()">Dejarlas así</button></div>`, b => { b.querySelector('#tpSh').onclick = () => { shuffle(m.deck); closeModal(); addLog(`${ME()} baraja su mazo.`); sync() } }) }],
      ['Descartar la de arriba', () => { const c = m.deck.shift(); if (c) { m.disc.push(c); addLog(`${ME()} Descarta ${CN(c.id)} de arriba de su mazo.`); sync() } }],
      ['Barajar', () => { shuffle(m.deck); addLog(`${ME()} baraja su mazo.`); sync() }],
    ]);
  } else if (z === 'disc') { viewDiscard() }
  else if (z === 'ofield') {
    const f = G.op.field.find(x => x.u === u);
    menu(e, c.n + ` · ${esc(G.opName)}`, [
      [f.fallen ? 'Reanimar' : 'Dejar Caído (por combate o efecto)', () => NET.send({ t: 'req', act: f.fallen ? 'raise' : 'fall', u })],
      ['Modificar Ataque / Defensa', () => modStats((a, d) => NET.send({ t: 'req', act: 'mod', u, ma: a, md: d }), f, c.n)],
      ['Devolver a la mano de su dueño', () => NET.send({ t: 'req', act: 'toHand', u })],
      ['Destruir', () => NET.send({ t: 'req', act: 'destroy', u }), 'd'],
    ]);
  } else if (z === 'oloc') { menu(e, c.n, [['Destruir', () => NET.send({ t: 'req', act: 'destroyLoc', u }), 'd']]) }
  else if (z === 'omins') { menu(e, c.n, [['Agotar este Mineral', () => NET.send({ t: 'req', act: 'tapMin', u })], ['Destruir este Mineral', () => NET.send({ t: 'req', act: 'destroyMin', u }), 'd']]) }
  else if (z === 'odisc') { modal(`<h3>Descartes de ${esc(G.opName)}</h3><div class="grid">${[...G.op.disc].reverse().map(i => cardImg(i)).join('')}</div><div class="acts"><button class="main" onclick="closeModal()">Cerrar</button></div>`, b => b.querySelectorAll('.card').forEach(el => el.onmouseenter = () => zoom(el.dataset.id))) }
});
$('#mLife').onclick = () => lifeModal(true);
$('#oLife').onclick = () => lifeModal(false);
$('#oLife').style.cursor = 'pointer';
$('#lifeMinus').onclick = () => changeLife(-1);
$('#lifePlus').onclick = () => changeLife(1);
$('#btnDraw').onclick = () => { drawOne(false); sync() };
$('#btnMull').onclick = mulligan;
$('#btnEnd').onclick = endTurn;
$('#oHand').onclick = e => menu(e, 'Mano del rival', [['Hacerle Descartar 1 al azar', () => NET.send({ t: 'req', act: 'discardRandom' })]]);
$('#btnLeave').onclick = () => modal(`<h3>¿Salir de la partida?</h3><p class="hint">La partida queda guardada en este navegador: si volvés a entrar con el mismo código y el mismo nombre, sigue donde quedó.</p><div class="acts"><button class="ghost" onclick="closeModal()">Seguir jugando</button><button class="ghost danger" id="lvDel">Salir y borrar la partida</button><button class="main" id="lvOk">Salir</button></div>`, b => {
  b.querySelector('#lvOk').onclick = () => { persist(); NET.close(); closeModal(); show('lobby'); setStatus('') };
  b.querySelector('#lvDel').onclick = () => { LS.del('xv_game_' + G.code); NET.close(); closeModal(); show('lobby'); setStatus('') };
});
$('#lnkRules').onclick = e => { e.preventDefault(); modal(`<h3>Reglas rápidas</h3>
<p><b>Preparación:</b> 60 de Vida, mazo de 35 cartas distintas, robás 4 y podés hacer Mulligan una vez. Quien empieza no Roba en su primer turno.</p><br>
<p><b>Tu turno:</b> al empezar se Reaniman tus Caídos, se Recargan tus Minerales y robás 1 (el juego lo hace solo). Después: bajá hasta 2 cartas a Minerales (Personajes con efecto o Ubicaciones), Invocá pagando al menos el Coste, Equipá 1 Objeto y atacá. Al final, mano máxima 6.</p><br>
<p><b>Resonancia:</b> si pagás un Personaje con al menos 1 Mineral de su afinidad, se activa su línea (Resonancia).</p><br>
<p><b>Combate:</b> Ataque contra Defensa. Gana el mayor; el que pierde queda Caído; empate, los dos. Atacar a un Caído lo Destruye. Si el rival no tiene Personajes En pie, atacás su Vida o su Ubicación. Un Personaje que cae pierde su Objeto.</p><br>
<p><b>Cómo se usa la mesa:</b> tocá una carta para ver sus acciones. Los efectos de las cartas los aplican los jugadores con las acciones del menú (Buscar, Destruir, Modificar Ataque, etc.). Las cartas del rival también tienen menú: el cambio lo aplica su dueño automáticamente.</p>
<div class="acts"><button class="main" onclick="closeModal()">Entendido</button></div>`) };

/* ---------------- arranque ---------------- */
fetch('data/cards.json').then(r => r.json()).then(data => {
  CARDS = data; CARDS.forEach(c => BY[c.id] = c);
  $('#inName').value = LS.get('xv_name', '');
  const q = new URLSearchParams(location.search).get('sala'); if (q) $('#inCode').value = q.toUpperCase();
  fillDeckSelect();
}).catch(() => toast('No se pudieron cargar las cartas. Abrí el juego desde la web (no como archivo suelto).', 8000));
