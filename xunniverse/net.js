'use strict';
/* =========================================================
   Xunniverse · conexión entre jugadores por un servidor de mensajes
   (MQTT por WebSocket). Funciona en cualquier red: no necesita
   conexión directa entre las computadoras. Se conecta a varios
   servidores públicos a la vez y descarta los mensajes repetidos,
   así si uno falla la partida sigue por otro.
   ========================================================= */
const Relay = (() => {
  const DEFAULT = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const q = new URLSearchParams(location.search).get('relay');
  const URLS = q ? q.split(',') : DEFAULT;
  let clients = [], topic = null, me = null, sid = null, seq = 0, peer = null, onMsg = null, onStatus = null, peerSeen = 0;
  const last = {}, buf = {}, timers = {};
  const rnd = () => Math.random().toString(36).slice(2, 10);
  const up = () => clients.filter(c => c.connected).length;

  function status() { onStatus && onStatus({ up: up(), total: clients.length, peer: !!peer, names: clients.filter(c => c.connected).map(c => c.__name) }) }
  function deliver(env) {
    const k = env.id + ':' + env.sid;
    if (last[k] == null) last[k] = env.seq - 1;
    if (env.seq <= last[k]) return;
    (buf[k] = buf[k] || {})[env.seq] = env.m;
    const flush = () => { while (buf[k][last[k] + 1] !== undefined) { const m = buf[k][last[k] + 1]; delete buf[k][last[k] + 1]; last[k]++; try { onMsg(m) } catch (e) { console.error(e) } } };
    flush();
    // si falta un mensaje por mucho tiempo, seguimos igual
    if (Object.keys(buf[k]).length && !timers[k]) timers[k] = setTimeout(() => { timers[k] = null; const ks = Object.keys(buf[k]).map(Number).sort((a, b) => a - b); if (ks.length) { last[k] = ks[0] - 1; flush() } }, 2500);
  }
  function receive(raw) {
    let env; try { env = JSON.parse(raw) } catch (e) { return }
    if (!env || env.id === me || !env.m) return;
    if (peer && env.id !== peer) { if (env.m.t === 'hello') send({ t: 'full' }); return }
    if (!peer) { if (env.m.t !== 'hello' && env.m.t !== 'start' && env.m.t !== 'resume') return; peer = env.id }
    peerSeen = Date.now();
    deliver(env)
  }
  function connect(code, handler, statusFn) {
    close(); onMsg = handler; onStatus = statusFn; topic = 'xunniverse/v2/' + code.toUpperCase();
    try { me = sessionStorage.getItem('xv_me_' + code) || rnd(); sessionStorage.setItem('xv_me_' + code, me) } catch (e) { me = me || rnd() }
    sid = rnd(); seq = 0; peer = null;
    for (const url of URLS) {
      const c = mqtt.connect(url, { clientId: 'xv_' + rnd(), clean: true, connectTimeout: 8000, reconnectPeriod: 3000, keepalive: 30 });
      c.__name = url.replace(/^wss?:\/\//, '').split(/[:/]/)[0];
      c.on('connect', () => { c.subscribe(topic, { qos: 1 }); status() });
      c.on('message', (t, payload) => { if (t === topic) receive(payload.toString()) });
      c.on('close', status); c.on('offline', status); c.on('error', e => console.warn('relay', c.__name, e && e.message));
      clients.push(c)
    }
    status()
  }
  function send(m) {
    if (!topic) return; const env = JSON.stringify({ id: me, sid, seq: ++seq, m });
    for (const c of clients) if (c.connected) c.publish(topic, env, { qos: 1 });
    if (!up()) console.warn('relay: sin servidores conectados')
  }
  function close() { for (const c of clients) try { c.end(true) } catch (e) { } clients = []; topic = null; peer = null }
  return { connect, send, close, get up() { return up() }, get peer() { return peer }, get lastSeen() { return peerSeen } }
})();
