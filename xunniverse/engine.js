'use strict';
/* =========================================================
   Xunniverse · motor de reglas (fase 2)
   - Lee el texto de los efectos de cada carta y lo convierte en
     efectos que el juego entiende (pasivos, al Invocar, una vez por
     turno, inicio de turno, combate). Lo que no entiende queda como
     efecto «manual»: se aplica desde el menú de efectos con la caja
     de herramientas.
   - Reglas estrictas: fases, límites por turno, costes, combate.
   Lo usan la mesa (app.js) y la IA (bot.js).
   ========================================================= */
const XE = (() => {
  const SIX = ['Rojo', 'Verde', 'Azul', 'Amarillo', 'Negro', 'Blanco'];
  const COLW = { roja: 'Rojo', rojo: 'Rojo', verde: 'Verde', azul: 'Azul', amarilla: 'Amarillo', amarillo: 'Amarillo', negra: 'Negro', negro: 'Negro', blanca: 'Blanco', blanco: 'Blanco' };
  let BY = {}, CARDS = [];
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[«»"().]/g, '').replace(/\s+/g, ' ').trim();
  const sing = s => s.split(' ').map(w => w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w).join(' ');
  function nameIs(cardName, ref) {
    const n = sing(norm(cardName)), r = sing(norm(ref)).replace(/^(el|la|los|las) /, '');
    if (!r) return false;
    if (n === r || n.startsWith(r + ' ') || n.replace(/^(el|la) /, '') === r) return true;
    if (!r.includes(' ') && n.split(' ').includes(r)) return true;
    return false
  }
  const splitNames = s => String(s).replace(/^(tus Personajes|tus personajes)\s+/i, '').split(/\s*,\s*|\s+y\s+|\s+o\s+|\s*\/\s*/).map(x => x.trim().replace(/^(el|la|los|las)\s+/i, '')).filter(Boolean);
  const num = s => parseInt(s, 10);

  /* ---------------- lectura de efectos ---------------- */
  const ZONES = { 'campo de batalla': 'field', 'zona de ubicacion': 'loc', 'zona de descartes': 'disc', 'zona de minerales': 'mins', 'mano': 'hand', 'resonancia': 'res' };
  function sentences(t) { return t.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚ])/).map(x => x.trim()).filter(Boolean) }

  // condición en texto → objeto
  function parseCond(c, card) {
    if (!c) return null; let m; const s = c.trim().replace(/^(si|mientras)\s+/i, '').replace(/,$/, '');
    if ((m = s.match(/^(.+?) est[aá]n? en (?:tu|el) Campo de batalla(?: (rival|de tu oponente|de cualquier jugador))?$/i))) return { t: 'inField', names: splitNames(m[1]), side: m[2] ? (/cualquier/i.test(m[2]) ? 'any' : 'opp') : 'own' };
    if ((m = s.match(/^(.+?) est[aá] En pie en tu Campo de batalla$/i))) return { t: 'inField', names: splitNames(m[1]), side: 'own', up: true };
    if ((m = s.match(/^(.+?) est[aá]n? en tu Zona de ubicaci[oó]n$/i))) return { t: 'loc', names: splitNames(m[1]) };
    if (/^tengas una Ubicaci[oó]n en tu Zona de ubicaci[oó]n$/i.test(s)) return { t: 'hasLoc' };
    if ((m = s.match(/^(.+?) est[aá] Equipad[oa] a (este Personaje|un Personaje propio)$/i))) return { t: 'eqNamed', names: splitNames(m[1]), any: /propio/.test(m[2]) };
    if ((m = s.match(/^est[aá] equipado con (.+)$/i)) || (m = s.match(/^tiene Equipada la (.+)$/i))) return { t: 'eqNamed', names: splitNames(m[1]) };
    if ((m = s.match(/^el Personaje equipado es de afinidad (\w+)$/i))) return { t: 'holderAf', af: COLW[norm(m[1])] };
    if ((m = s.match(/^el Personaje equipado es (.+)$/i))) return { t: 'holderIs', names: splitNames(m[1]) };
    if ((m = s.match(/^(.+?) est[aá] en tu Zona de descartes$/i)) || (m = s.match(/^(.+?) est[eé] en tu Zona de descartes$/i))) return { t: 'inDisc', names: splitNames(m[1]) };
    if (/^tu Vida (?:sea|es) menor que la de tu oponente$/i.test(s)) return { t: 'lifeLess' };
    if ((m = s.match(/^tu Vida es (\d+) o menos$/i))) return { t: 'lifeMax', n: num(m[1]) };
    if (/^un Personaje rival tiene un Objeto Equipado$/i.test(s)) return { t: 'oppHasEq' };
    if (/^el Personaje equipado est[eé] En pie$/i.test(s)) return { t: 'holderUp' };
    if ((m = s.match(/^tienes (?:otro|un) Personaje(?: de afinidad (\w+))? En pie$/i))) return { t: 'ownUp', af: m[1] ? COLW[norm(m[1])] : null };
    if ((m = s.match(/^tu Zona de minerales tiene cartas de al menos (\d+) afinidades distintas$/i))) return { t: 'minColors', n: num(m[1]) };
    if (/^hay alg[uú]n Personaje Ca[ií]do en el Campo de batalla$/i.test(s)) return { t: 'anyFallen' };
    if ((m = s.match(/^tienes un Personaje En pie equipado con (.+)$/i))) return { t: 'ownEqUp', names: splitNames(m[1]) };
    return { t: 'unknown', text: c }
  }

  // bonos «+3 de Ataque y +2 de Defensa»
  function parseBonus(s) {
    let a = 0, d = 0, found = false, m; const re = /([+-]\s?\d+)\s*(?:de\s+)?(Ataque|Defensa)/gi;
    while ((m = re.exec(s))) { const v = num(m[1].replace(/\s/g, '')); if (/ataque/i.test(m[2])) a += v; else d += v; found = true }
    // «+4 de Ataque y +4 de Defensa» ya cubierto; «+4 Ataque y +4 Defensa» también
    return found ? { a, d } : null
  }
  // a quién afecta
  function parseTarget(t, card) {
    const s = t.trim().replace(/^(?:además\s+)/i, ''); let m;
    if (/^(este Personaje|[ée]l)$/i.test(s) || nameIs(card.n, s) || norm(card.n).startsWith(norm(s))) return { t: 'self' };
    if (/^el Personaje equipado$/i.test(s)) return { t: 'holder' };
    if (/^tus otros Personajes$/i.test(s)) return { t: 'own', notSelf: true };
    if ((m = s.match(/^tus Personajes de afinidad (\w+)$/i))) return { t: 'own', af: COLW[norm(m[1])] };
    if (/^tus Personajes Sin efecto$/i.test(s)) return { t: 'own', cl: 'Sin efecto' };
    if (/^tus Personajes sin Objetos Equipados$/i.test(s)) return { t: 'own', noEq: true };
    if (/^tus Personajes$/i.test(s)) return { t: 'own' };
    if (/^Todos los Personajes en juego$/i.test(s)) return { t: 'all' };
    if ((m = s.match(/^(?:tus Personajes )?(.+)$/i))) { const names = splitNames(m[1]); if (names.length && names.some(n => CARDS.some(c => nameIs(c.n, n))) && names.every(n => n.split(' ').length <= 4)) return { t: 'named', names } }
    return null
  }

  // efecto pasivo de estadísticas
  function parseStatic(body, card, zone) {
    let cond = null, s = body.trim().replace(/\.$/, ''), m; let fresh = false;
    if (/ el turno en que (?:es|son) Invocad[oa]s?$/i.test(s)) { fresh = true; s = s.replace(/ el turno en que (?:es|son) Invocad[oa]s?$/i, '') }
    if (/hasta el final|por cada|cuando|Al Invocar|Una vez|puedes|si lo haces/i.test(s) && !/^Mientras|^Si/i.test(s)) return null;
    if (/hasta el final|cuando ataca|cuando atacan|mientras atacan|que atacan/i.test(s)) return null;
    // «; si es X, gana +8 de Ataque en su lugar» / «(+5 si es Solobar)»
    let subs = []; const paren = s.match(/\(\s*([+-]\d+)\s+si es (.+?)\)/i);
    if (paren) { subs.push({ names: splitNames(paren[2]), repl: true, b: { a: num(paren[1]), d: 0 } }); s = s.replace(paren[0], '').trim() }
    const semi = s.split(/;\s*/); s = semi[0];
    for (const x of semi.slice(1)) { const mm = x.match(/^si es (.+?), (?:gana|tiene)(?: además)? (.+?)( en su lugar)?$/i); if (mm) subs.push({ names: splitNames(mm[1]), repl: !!mm[3], b: parseBonus(mm[2]) }); }
    if ((m = s.match(/^((?:Si|Mientras) .+?), (.+)$/i))) { cond = parseCond(m[1], card); s = m[2] }
    m = s.match(/^(?:(.+?)\s+)?(?:gana|ganan|tiene|tienen)(?: además| también)?\s+(.+)$/i) || s.match(/^(.+?)\s+también tiene\s+(.+)$/i);
    if (!m) return null;
    const b = parseBonus(m[2]); if (!b) return null;
    const tgt = m[1] ? parseTarget(m[1], card) : { t: card.t === 'O' ? 'holder' : 'self' };
    if (!tgt) return null;
    if (cond && cond.t === 'unknown') return null;
    return { kind: 'stat', zone, cond, tgt, b, subs, fresh, extra: /no puede ser Destruid/i.test(m[2]) ? 'noDestroy' : null }
  }

  // reglas sobre atacar
  function parseRule(body, card, zone) {
    let s = body.trim().replace(/\.$/, ''), cond = null, m;
    if ((m = s.match(/^((?:Si|Mientras) .+?), (.+)$/i))) { cond = parseCond(m[1], card); s = m[2]; if (cond.t === 'unknown') return null }
    const once = /Una vez por partida/i.test(body) ? 'game' : /Una vez por turno/i.test(body) ? 'turn' : null;
    s = s.replace(/^Una vez por (turno|partida),\s*/i, '');
    const tgt = /^(?:Tus Personajes)/i.test(s) ? { t: 'own' } : (card.t === 'O' ? { t: 'holder' } : { t: 'self' });
    if (/puede(?:n)? atacar (?:dos veces por turno|dos veces en un mismo turno)/i.test(s)) return { kind: 'rule', rule: 'twice', zone, cond, tgt, once };
    if (/puede atacar el turno en que (?:es|fue|se) Invoca/i.test(s) && !/uno de tus|un Personaje de afinidad/i.test(s)) return { kind: 'rule', rule: 'rush', zone, cond, tgt };
    if (/puede atacar direct/i.test(s)) return { kind: 'rule', rule: 'direct', zone, cond, tgt, once };
    if (/no pueden ser atacados el turno en que son Invocados/i.test(s)) return { kind: 'rule', rule: 'noAtkNew', zone, cond, tgt: { t: 'own' } };
    if ((m = s.match(/no puede ser atacad[oa](?: mientras (.+?) est[eé] en tu Campo de batalla)?$/i))) return { kind: 'rule', rule: 'noAtk', zone, cond: cond || (m[1] ? { t: 'inField', names: splitNames(m[1]), side: 'own' } : null), tgt };
    if (/no puede ser Destruid[oa] por efectos de cartas/i.test(s)) return { kind: 'rule', rule: 'noFxDestroy', zone, cond, tgt };
    if (/no puede ser Destruid[oa]$/i.test(s)) return { kind: 'rule', rule: 'noDestroy', zone, cond, tgt };
    if (/pero no puede atacar$/i.test(s)) return { kind: 'rule', rule: 'noAttack', zone, cond, tgt, alsoStat: parseBonus(s) };
    if (/y puede atacar$/i.test(s)) return { kind: 'rule', rule: 'canAttack', zone, cond, tgt, alsoStat: parseBonus(s) };
    if ((m = s.match(/^Solo puede Equiparse a un Personaje de coste (\d+) o más$/i))) return { kind: 'rule', rule: 'eqMinCost', n: num(m[1]) };
    if ((m = s.match(/^Solo puede Equiparse a un Personaje que tenga (.+) Equipada$/i))) return { kind: 'rule', rule: 'eqNeeds', names: splitNames(m[1]) };
    if (/^(Este Personaje )?no puede atacar$/i.test(s)) return { kind: 'rule', rule: 'noAttack', zone, cond, tgt };
    if ((m = s.match(/^(?:Si (?:el Personaje equipado|este Personaje) )?pierde un combate en el que atac[oó], no queda Ca[ií]do$/i))) return { kind: 'rule', rule: 'noFallAtk', zone, cond, tgt };
    if ((m = s.match(/^Daregis no puede atacar$/i))) return { kind: 'rule', rule: 'noAttack', zone, cond, tgt };
    return null
  }

  // búsqueda: «la Guitarra Dimensional o un Personaje de coste 8 o menos»
  function parseSearchSpec(s) {
    const alts = s.replace(/^(?:el|la|un|una)\s+/i, '').split(/\s+o\s+(?=(?:el|la|un|una)\s|[A-ZÁÉÍÓÚ])(?:el\s+|la\s+|un\s+|una\s+)?/); const out = [];
    for (let a of alts) {
      a = a.trim(); let m;
      if (/^Ubicaci[oó]n$/i.test(a)) out.push({ type: 'U' });
      else if (/^Objeto$/i.test(a)) out.push({ type: 'O' });
      else if ((m = a.match(/^Personaje(?: (Sin efecto|con efecto))?(?: de afinidad (\w+))?(?: de coste (\d+) o menos)?$/i))) out.push({ type: 'P', cl: m[1] ? (/sin/i.test(m[1]) ? 'Sin efecto' : 'Con efecto') : null, af: m[2] ? COLW[norm(m[2])] : null, max: m[3] ? num(m[3]) : null });
      else if (CARDS.some(c => nameIs(c.n, a))) out.push({ name: a });
      else return null
    }
    return out.length ? out : null
  }
  // operaciones de un efecto (lo que hace)
  function parseOps(text, card) {
    let s = text.trim().replace(/\.$/, '').replace(/^puedes\s+/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim(); let m; const ops = [];
    const self = card.n;
    const parts = s.split(/;\s*si lo haces,\s*|\s+y\s+(?=tu oponente|ganas|Roba)/i);
    for (let p of parts) {
      p = p.trim().replace(/^puedes\s+/i, '').replace(/^además\s+/i, '');
      if ((m = p.match(/^Busca(?:r)? en tu mazo (.+?)(?: y (?:ponerl[oa]|ponl[oa]|añadirl[oa]|añádel[oa]) (?:en|a) tu mano)?$/i)) || (m = p.match(/^Buscar (.+?) en tu mazo y añádel[oa] a tu mano$/i))) {
        let spec = m[1], inv = false; const mi = spec.match(/^(.+?) e Invocarlo sin coste$/i); if (mi) { spec = mi[1]; inv = true }
        const sp = parseSearchSpec(spec); if (!sp) return null; ops.push({ op: 'search', spec: sp, invoke: inv }); continue
      }
      if ((m = p.match(/^tu oponente pierde (\d+) de Vida$/i))) { ops.push({ op: 'oppLife', n: -num(m[1]) }); continue }
      if ((m = p.match(/^(?:para )?ganar? (\d+) de Vida(?: más.*)?$/i)) || (m = p.match(/^ganas (\d+) de Vida(?: más.*)?$/i))) { ops.push({ op: 'myLife', n: num(m[1]) }); continue }
      if ((m = p.match(/^pierdes (\d+) de Vida$/i))) { ops.push({ op: 'myLife', n: -num(m[1]) }); continue }
      if ((m = p.match(/^tu oponente (?:además )?Descarta (\d+) cartas? de su mano(?: al azar)?$/i))) { ops.push({ op: 'oppDiscard', n: num(m[1]) }); continue }
      if ((m = p.match(/^Robas (\d+) cartas? y después Descartas (\d+)$/i))) { ops.push({ op: 'draw', n: num(m[1]) }, { op: 'discardSelf', n: num(m[2]) }); continue }
      if ((m = p.match(/^(?:Robar?|Robas) (\d+) cartas?$/i))) { ops.push({ op: 'draw', n: num(m[1]) }); continue }
      if (/^cada jugador Roba 1 carta$/i.test(p)) { ops.push({ op: 'draw', n: 1 }, { op: 'oppDraw', n: 1 }); continue }
      if ((m = p.match(/^Destruir? la Ubicaci[oó]n de tu oponente$/i))) { ops.push({ op: 'destroyOppLoc' }); continue }
      if ((m = p.match(/^Destruye todos los Personajes Ca[ií]dos de tu oponente$/i))) { ops.push({ op: 'destroyOpp', all: true, fallen: true }); continue }
      if ((m = p.match(/^(?:Destruir|Destruye) un Personaje(?: rival| de tu oponente)?( En pie| Ca[ií]do)?(?: de tu oponente)?(?: (?:con|de) coste (\d+) o menos)?(?: sin atacarlo)?$/i))) { ops.push({ op: 'destroyOpp', fallen: m[1] ? (/ca/i.test(m[1]) ? true : false) : null, max: m[2] ? num(m[2]) : null }); continue }
      if ((m = p.match(/^(?:dejar Ca[ií]do a|enlazar a) un Personaje de tu oponente con coste (\d+) o menos(?:: queda Ca[ií]do)?$/i)) || (m = p.match(/^un Personaje(?: rival)? En pie(?: de tu oponente)?(?: (?:con|de) coste (\d+) o menos)? qued[ae] Ca[ií]do$/i))) { ops.push({ op: 'fallOpp', max: m[1] ? num(m[1]) : null }); continue }
      if ((m = p.match(/^los Personajes En pie de tu oponente de coste (\d+) o menos quedan Ca[ií]dos$/i))) { ops.push({ op: 'fallOpp', all: true, max: num(m[1]) }); continue }
      if (/^el Personaje rival de mayor coste queda Ca[ií]do$/i.test(p)) { ops.push({ op: 'fallOpp', highest: true }); continue }
      if (/^Recarga(?:r)? todas las cartas de tu Zona de minerales$|^Recargar todos tus Minerales$/i.test(p)) { ops.push({ op: 'recharge', n: 99 }); continue }
      if ((m = p.match(/^Recarga(?:r)? (\d+) (?:de tus Minerales|cartas? (?:de afinidad (\w+) )?de tu Zona de minerales|Minerale?s? propios?(?: de afinidad (\w+)(?: o (\w+))?)?)$/i))) { const afs = [m[2], m[3], m[4]].filter(Boolean).map(x => COLW[norm(x)]); ops.push({ op: 'recharge', n: num(m[1]), af: afs.length ? afs : null }); continue }
      if ((m = p.match(/^Agota(?:r)? (\d+) (?:cartas? de la Zona de minerales de tu oponente|Minerale?s? de tu oponente)$/i))) { ops.push({ op: 'tapOpp', n: num(m[1]) }); continue }
      if ((m = p.match(/^Reanimar a (?:uno de tus Personajes Ca[ií]dos|un Personaje propio Ca[ií]do)$/i)) || (m = p.match(/^Reanima(?:r)? un Personaje propio Ca[ií]do$/i))) { ops.push({ op: 'reanimate' }); continue }
      if (/^Reanimar a todos tus Personajes Ca[ií]dos$/i.test(p)) { ops.push({ op: 'reanimate', all: true }); continue }
      if ((m = p.match(/^Reanimar a (.+)$/i)) && CARDS.some(c => nameIs(c.n, m[1]))) { ops.push({ op: 'reanimate', names: splitNames(m[1]) }); continue }
      if ((m = p.match(/^devolver a la mano de su dueño un Personaje(?: (rival En pie|Ca[ií]do|de tu oponente))? con coste (\d+) o menos$/i))) { ops.push({ op: 'bounce', who: m[1] ? (/ca/i.test(m[1]) ? 'fallen' : 'opp') : 'opp', up: m[1] && /pie/i.test(m[1]), max: num(m[2]) }); continue }
      if ((m = p.match(/^Invocar sin coste (?:a )?(.+?) desde (tu mazo|tu Zona de descartes|tu mano)(?: o (?:de )?(tu Zona de descartes|tu mazo))?$/i))) {
        const from = [m[2], m[3]].filter(Boolean).map(x => /mazo/.test(x) ? 'deck' : /descartes/.test(x) ? 'disc' : 'hand');
        let who = m[1], spec;
        if ((spec = who.match(/^un Personaje(?: (Sin efecto))?(?: de afinidad (\w+))?(?: (?:de|con) coste (\d+) o menos)?$/i))) spec = { cl: spec[1] ? 'Sin efecto' : null, af: spec[2] ? COLW[norm(spec[2])] : null, max: spec[3] ? num(spec[3]) : null };
        else if (/^este Personaje$/i.test(who) || nameIs(self, who)) spec = { name: self };
        else if (CARDS.some(c => nameIs(c.n, who))) spec = { name: who };
        else return null;
        ops.push({ op: 'freeInvoke', from, spec }); continue
      }
      if (/^Invocar sin coste un Personaje de tu mano o de tu Zona de descartes$/i.test(p)) { ops.push({ op: 'freeInvoke', from: ['hand', 'disc'], spec: {} }); continue }
      if (/^Invocar un Personaje de tu Zona de descartes pagando su coste$/i.test(p)) { ops.push({ op: 'payInvoke', from: ['disc'], spec: {} }); continue }
      if ((m = p.match(/^(.+?) (?:gana|tiene) (.+?) hasta el final (?:del turno|de tu siguiente turno)$/i))) {
        if (/\+\d+ \w+ o \+\d+/.test(m[2])) { const mm = m[2].match(/\+(\d+) (\w+) o \+(\d+) (\w+)/); ops.push({ op: 'tempChoice', opts: [{ a: /ataque/i.test(mm[2]) ? num(mm[1]) : 0, d: /defensa/i.test(mm[2]) ? num(mm[1]) : 0 }, { a: /ataque/i.test(mm[4]) ? num(mm[3]) : 0, d: /defensa/i.test(mm[4]) ? num(mm[3]) : 0 }] }); continue }
        const b = parseBonus(m[2]); if (!b) return null; const two = /siguiente/i.test(p);
        let mm;
        if ((mm = m[1].match(/^un Personaje propio(?: de afinidad (\w+))?$/i))) ops.push({ op: 'tempOwn', b, two, af: mm[1] ? COLW[norm(mm[1])] : null });
        else if ((mm = m[1].match(/^uno de tus Personajes (?:con|de) coste (\d+) o menos$/i))) ops.push({ op: 'tempOwn', b, two, max: num(mm[1]) }); else ops.push({ op: 'tempSelf', b, two }); continue
      }
      if ((m = p.match(/^gana (.+?) hasta el final de tu siguiente turno$/i))) { const b = parseBonus(m[1]); if (!b) return null; ops.push({ op: 'tempSelf', b, two: true }); continue }
      if ((m = p.match(/^uno de tus Personajes con coste (\d+) o menos puede atacar el turno en que se Invoca$/i))) { ops.push({ op: 'grantRush', max: num(m[1]) }); continue }
      if ((m = p.match(/^un Personaje de afinidad (\w+) puede atacar el turno en que es Invocado$/i))) { ops.push({ op: 'grantRush', af: COLW[norm(m[1])] }); continue }
      if (/^(?:Este Personaje|.+?) puede atacar el turno en que es Invocado$/i.test(p)) { ops.push({ op: 'rushSelf' }); continue }
      if ((m = p.match(/^Agotar? (\d+) carta de la Zona de minerales de tu oponente$/i))) { ops.push({ op: 'tapOpp', n: num(m[1]) }); continue }
      if (/^tu oponente Destruye uno de sus Personajes En pie, a su elecci[oó]n$/i.test(p)) { ops.push({ op: 'oppSacrifice' }); continue }
      return null
    }
    return ops.length ? ops : null
  }
  // costes de un efecto activado
  function parseCost(s) {
    let m; s = s.trim();
    if ((m = s.match(/^Descartar (\d+) cartas? de tu mano$/i))) return { c: 'discard', n: num(m[1]) };
    if ((m = s.match(/^pagando (\d+) puntos de vida$/i)) || (m = s.match(/^perder (\d+) de Vida$/i))) return { c: 'life', n: num(m[1]) };
    if ((m = s.match(/^dejar Ca[ií]do a (un|otro) Personaje propio(?: En pie)?$/i))) return { c: 'fallOwn', other: m[1] === 'otro' };
    if (/^Destruir (?:este Objeto|esta Ubicaci[oó]n)(?: \(.+\))?$/i.test(s)) return { c: 'destroyThis' };
    if (/^Destruir (?:uno de tus otros Personajes|otro Personaje propio)$/i.test(s)) return { c: 'destroyOwn', other: true };
    if (/^Destruir un Personaje propio Ca[ií]do$/i.test(s)) return { c: 'destroyOwnFallen' };
    if (/^Agotar a .+$/i.test(s)) return { c: 'tapThis' };
    if ((m = s.match(/^Agotar (?:una|1) carta de afinidad (\w+) de tu Zona de minerales$/i))) return { c: 'tapOwnAf', af: COLW[norm(m[1])] };
    return null
  }
  function parseActivated(body, card, zone) {
    let s = body.trim().replace(/\.$/, ''), m, cond = null;
    const once = /Una vez por partida/i.test(s) ? 'game' : /Una vez por turno/i.test(s) ? 'turn' : null;
    s = s.replace(/^(?:Si (.+?), )?Una vez por (?:turno|partida),\s*/i, (x, c) => { if (c) cond = parseCond(c, card); return '' });
    if ((m = s.match(/^si (.+?), (puedes .+|.+)$/i)) && !/^si lo haces/i.test(s)) { cond = parseCond(m[1], card); s = m[2] }
    if (cond && cond.t === 'unknown') return { kind: 'manual', once, zone, act: true };
    if (/^cuando|^al inicio|^al final/i.test(s)) return null;
    s = s.replace(/^puedes\s+/i, '');
    let cost = null, eff = s;
    if ((m = s.match(/^(.+?)(?::| para (?=[A-Za-zÁÉÍÓÚáéíóú]))\s*(.+)$/))) { const c = parseCost(m[1]); if (c) { cost = c; eff = m[2] } }
    if (!cost && (m = s.match(/^pagando (\d+) puntos de vida, (?:puedes )?(.+)$/i))) { cost = { c: 'life', n: num(m[1]) }; eff = m[2] }
    const ops = parseOps(eff, card);
    if (!ops) return { kind: 'manual', once, zone, act: true, cond };
    return { kind: 'act', once, zone, cond, cost, ops }
  }

  function compile(card) {
    const E = [];
    for (const raw of (card.fx || '').split('\n')) {
      let line = raw.trim().replace(/^•\s*/, ''); if (!line) continue;
      const zm = line.match(/^\(([^)]+)\)\s*(.*)$/); const zone = zm ? (ZONES[norm(zm[1])] || 'field') : 'field'; const body = zm ? zm[2] : line;
      const base = { text: line, card: card.id };
      if (zone === 'res') { E.push(Object.assign(base, parseRes(body, card))); continue }
      const outs = [];
      for (const sen of sentences(body)) outs.push(parseLine(sen, card, zone));
      if (outs.length === 1) E.push(Object.assign(base, outs[0], { zone }));
      else outs.forEach((o, i) => E.push(Object.assign({ text: line, card: card.id, part: i }, o, { zone })));
    }
    E.forEach((e, i) => e.idx = i);
    return E
  }
  function parseRes(body, card) {
    let m; const s = body.trim().replace(/\.$/, '');
    if ((m = s.match(/^Su efecto al Invocar puede Destruir un Personaje de coste (\d+) o menos$/i))) return { kind: 'resMod', mod: { max: num(m[1]) } };
    if ((m = s.match(/^Su efecto al Invocar Agota (\d+) cartas en lugar de \d+$/i))) return { kind: 'resMod', mod: { n: num(m[1]) } };
    if (/^Su efecto al Invocar solo te hace Robar a vos$/i.test(s)) return { kind: 'resMod', mod: { noOppDraw: true } };
    if (/^El Personaje que Buscas al Invocarla puede ser de cualquier coste$/i.test(s)) return { kind: 'resMod', mod: { anyCost: true } };
    if (/puede atacar el turno en que es Invocado/i.test(s)) return { kind: 'resRule', rule: 'rush' };
    if ((m = s.match(/^(?:Este Personaje|\S+) gana (.+?)( el turno en que es Invocad[oa])?$/i))) { const b = parseBonus(m[1]); if (b) return { kind: 'resStat', b, fresh: !!m[2] } }
    if ((m = s.match(/^Al Invocar(?:lo| a .+?), (.+)$/i))) { const ops = parseOps(m[1], card); if (ops) return { kind: 'invoke', res: true, ops, optional: /^puedes/i.test(m[1]) } }
    return { kind: 'manual', res: true, note: true }
  }
  function parseLine(s, card, zone) {
    let m; s = s.trim().replace(/\.$/, '').replace(/\s*\((?![+\d])[^)]*\)$/, '');
    // al Invocar
    if ((m = s.match(/^(?:Al Invocar a .+?|Cuando Invocas a (?:este Personaje|.+?)|Cuando (?:este Personaje|.+?) es Invocado),\s*(.+)$/i))) { const ops = parseOps(m[1], card); return ops ? { kind: 'invoke', ops, optional: /^puedes/i.test(m[1]) } : { kind: 'manual', trig: 'invoke' } }
    if ((m = s.match(/^Cuando Equipas este Objeto,\s*(.+)$/i))) { const ops = parseOps(m[1], card); return ops ? { kind: 'equip', ops, optional: /^puedes/i.test(m[1]) } : { kind: 'manual', trig: 'equip' } }
    // inicio de turno
    if ((m = s.match(/^(?:(Si .+?), )?al inicio de tu turno,?\s*(.+)$/i))) {
      const cond = m[1] ? parseCond(m[1], card) : null; let rest = m[2], cond2 = null, mm;
      if ((mm = rest.match(/^si (.+?), (.+)$/i))) { cond2 = parseCond(mm[1], card); rest = mm[2] }
      const ops = parseOps(rest, card); if (!ops || (cond && cond.t === 'unknown') || (cond2 && cond2.t === 'unknown')) return { kind: 'manual', trig: 'start' };
      return { kind: 'start', cond: cond || cond2, ops, optional: /^puedes/i.test(rest) }
    }
    if ((m = s.match(/^(Si .+?), (.+?) en su lugar$/i))) { const ops = parseOps(m[2].replace(/ en su lugar$/, ''), card); const c = parseCond(m[1], card); if (ops && c.t !== 'unknown') return { kind: 'startRepl', cond: c, ops } }
    if ((m = s.match(/^(Si .+?), gana además (.+?) y no pierdes Vida$/i))) { const c = parseCond(m[1], card); const b = parseBonus(m[2]); if (b && c.t !== 'unknown') return { kind: 'stat', cond: c, tgt: { t: 'holder' }, b, subs: [], cancelsStartLoss: true } }
    // combate
    if ((m = s.match(/^Cuando un Personaje de tu oponente ataca, tu oponente pierde (\d+) de Vida$/i))) return { kind: 'onOppAttack', n: num(m[1]) };
    if ((m = s.match(/^(?:(Si .+?), )?(?:(Una vez por turno), )?cuando un Personaje propio(?: de afinidad (\w+))? deja Ca[ií]do a un Personaje (?:rival|de tu oponente),\s*(.+)$/i))) {
      const cond = m[1] ? parseCond(m[1], card) : null; const ops = parseOps(m[4], card); if (!ops || (cond && cond.t === 'unknown')) return { kind: 'manual', trig: 'ko' };
      return { kind: 'onKO', any: true, af: m[3] ? COLW[norm(m[3])] : null, ops, cond, once: m[2] ? 'turn' : null, on: 'fall', optional: /^puedes/i.test(m[4]) }
    }
    if ((m = s.match(/^(?:Una vez por turno, )?cuando (?:el Personaje equipado|este Personaje|.+?) ataca(?: directamente a la Vida de tu oponente)?,\s*(.+)$/i)) || (m = s.match(/^(?:Si el Personaje equipado es .+?, )?cada vez que ataca\s*(.+)$/i))) {
      const direct = /directamente a la Vida/i.test(s); const cm = s.match(/^Si el Personaje equipado es (.+?), cada vez/i);
      if ((mm => mm)(m[1].match(/^el Personaje defensor tiene (-\d+) de Defensa/i))) return { kind: 'combat', who: 'atk', defMod: num(m[1].match(/(-\d+)/)[1]) };
      const ops = parseOps(m[1].replace(/^,\s*/, ''), card); if (!ops) return { kind: 'manual', trig: 'attack' };
      return { kind: 'onAttack', ops, once: /^Una vez por turno/i.test(s) ? 'turn' : null, direct, cond: cm ? { t: 'holderIs', names: splitNames(cm[1]) } : null }
    }
    if ((m = s.match(/^(?:(Si .+?), )?(?:(Una vez por turno), )?cuando (?:el Personaje equipado|este Personaje|.+?) (deja Ca[ií]do(?: o Destruye)?|Destruye) a un Personaje(?: rival| de tu oponente| con efecto)?(?: en combate)?,\s*(.+)$/i))) {
      const cond = m[1] ? parseCond(m[1], card) : null; let rest = m[4];
      if (/^(?:lo|ese Personaje) (?:Destruye|es Destruido|Destruye ese Personaje)|^Destruye ese Personaje|^ese Personaje es Destruido/i.test(rest)) return { kind: 'onKO', ops: [{ op: 'destroyTarget' }], cond, once: m[2] ? 'turn' : null, on: /Destruye a/i.test(m[3]) ? 'destroy' : 'fall' };
      const ops = parseOps(rest, card); if (!ops || (cond && cond.t === 'unknown')) return { kind: 'manual', trig: 'ko' };
      return { kind: 'onKO', ops, cond, once: m[2] ? 'turn' : null, on: /^Destruye/i.test(m[3]) ? 'destroy' : 'fall' }
    }
    if ((m = s.match(/^(?:Una vez por turno, )?cuando un Personaje (?:rival|de tu oponente) quede Ca[ií]do, tu oponente pierde (\d+) de Vida$/i))) return { kind: 'onOppFall', n: num(m[1]), once: /Una vez/i.test(s) ? 'turn' : null };
    if ((m = s.match(/^(?:(Una vez por turno), )?cuando un Personaje propio es Destruido, (tu oponente pierde|ganas) (\d+) de Vida$/i))) return { kind: 'onOwnDestroyed', ops: [{ op: /oponente/.test(m[2]) ? 'oppLife' : 'myLife', n: /oponente/.test(m[2]) ? -num(m[3]) : num(m[3]) }], once: m[1] ? 'turn' : null };
    if ((m = s.match(/^(?:Una vez por turno, )?cuando un Personaje propio Sin efecto queda Ca[ií]do en combate, ganas (\d+) de Vida$/i))) return { kind: 'onOwnFall', cl: 'Sin efecto', ops: [{ op: 'myLife', n: num(m[1]) }], once: 'turn' };
    if (/^Cuando este Personaje queda Ca[ií]do en combate, el Personaje que lo atac[oó] tambi[eé]n queda Ca[ií]do$/i.test(s)) return { kind: 'onOwnFall', self: true, ops: [{ op: 'fallAttacker' }] };
    if ((m = s.match(/^(?:Una vez por turno, )?cuando (.+?) es atacad[oa], (?:puedes cancelar ese ataque|puede(?:s)? (?:hacer que )?esquiv(?:e|ar) el ataque)/i))) return { kind: 'dodge', once: /Una vez/i.test(s) ? 'turn' : null };
    if ((m = s.match(/^Si (.+?) va a ser Destruid[oa], en su lugar vuelve a la mano de su dueño$/i))) return { kind: 'repl', repl: 'hand', self: true };
    if (/^Una vez por turno, cuando un Personaje propio va a ser Destruido, en su lugar queda Ca[ií]do$/i.test(s)) return { kind: 'repl', repl: 'fall', any: true, once: 'turn' };
    if ((m = s.match(/^(?:El Errante|este Personaje|.+?) gana (\+\d+) de Ataque cuando ataca a un Personaje de afinidad (\w+)$/i))) return { kind: 'combat', who: 'atk', atkModVs: { a: num(m[1]), af: COLW[norm(m[2])] } };
    if ((m = s.match(/^Los Personajes de tu oponente que atacan a este Personaje tienen (-\d+) de Ataque/i))) return { kind: 'combat', who: 'def', attackerMod: num(m[1]) };
    if ((m = s.match(/^Los Personajes de tu oponente ganan (\+\d+) Ataque cuando atacan al Personaje equipado$/i))) return { kind: 'combat', who: 'def', attackerMod: num(m[1]) };
    if ((m = s.match(/^Los Personajes de tu oponente pierden (\d+) de Ataque mientras atacan$/i))) return { kind: 'combat', who: 'loc', attackerMod: -num(m[1]) };
    if ((m = s.match(/^Al final de tu turno, Descarta 1 carta de tu mano o Destruye este Objeto$/i))) return { kind: 'endUpkeep' };
    if (/^El coste de invocaci[oó]n se reduce a la mitad$/i.test(s)) return { kind: 'costHalf' };
    if (/^Solo puedes invocar un personaje por turno$/i.test(s)) return { kind: 'oneInvoke' };
    if ((m = s.match(/^Si (.+?), (.+?) cuesta (\d+) menos$/i))) { const c = parseCond(m[1], card); if (c.t !== 'unknown') return { kind: 'costMinus', cond: c, n: num(m[3]) } }
    if ((m = s.match(/^Si (.+?), puedes Invocar este Personaje pagando la mitad de su coste$/i))) { const c = parseCond(m[1], card); if (c.t !== 'unknown') return { kind: 'costHalfSelf', cond: c } }
    if ((m = s.match(/^Las cartas de afinidad (\w+) de tu Zona de minerales aportan \+(\d+) Mineral$/i))) return { kind: 'minBonus', af: COLW[norm(m[1])], n: num(m[2]) };
    if ((m = s.match(/^Si (.+?), cada carta de afinidad (\w+) en ella aporta \+(\d+) Mineral$/i))) { const c = parseCond(m[1], card); return { kind: 'minBonus', cond: c, af: COLW[norm(m[2])], n: num(m[3]) } }
    if (/^Una vez por turno, cuando Agotes a .+? para pagar, cuenta como una carta de cualquier afinidad y aporta \+(\d+) de Mineral$/i.test(s)) return { kind: 'wildMin', n: num(s.match(/\+(\d+)/)[1]) };
    if ((m = s.match(/^Una vez por turno, cuando Agotes a .+? para pagar(?: un Personaje de afinidad (\w+))?, (.+)$/i))) {
      const af = m[1] ? COLW[norm(m[1])] : null; let rest = m[2], cond = null, mm;
      if ((mm = rest.match(/^aporta \+(\d+) de Mineral$/i))) return { kind: 'minPay', af, bonus: num(mm[1]), once: 'turn' };
      if ((mm = rest.match(/^si tienes (\d+) cartas o menos en la mano, (.+)$/i))) { cond = { t: 'handMax', n: num(mm[1]) }; rest = mm[2] }
      const ops = parseOps(rest, card); if (ops) return { kind: 'minPay', af, cond, ops, once: 'turn' }
    }
    if ((m = s.match(/^Aporta \+(\d+) de Mineral si (.+)$/i))) { const c = parseCond(m[2], card); if (c.t !== 'unknown') return { kind: 'minSelf', n: num(m[1]), cond: c } }
    if ((m = s.match(/^Una vez por turno, puedes bajar 1 carta adicional a tu Zona de minerales$/i))) return { kind: 'extraMin' };
    if ((m = s.match(/^Tus Personajes Jennifer.+?ganan (.+)$/i))) { const names = s.replace(/^Tus Personajes\s+/i, '').replace(/\s+ganan.*$/i, ''); return { kind: 'stat', cond: null, tgt: { t: 'named', names: splitNames(names) }, b: parseBonus(m[1]), subs: [] } }
    if ((m = s.match(/^(.+?) gana (\+\d+) (?:de )?Ataque y (\+\d+) de Defensa por cada afinidad distinta entre las cartas de tu Zona de minerales$/i))) return { kind: 'statPerColor', a: num(m[2]), d: num(m[3]) };
    if ((m = s.match(/^(.+?) gana (\+\d+) Ataque por cada Objeto que tenga equipado$/i))) return { kind: 'statPerEq', a: num(m[2]) };
    const r = parseRule(s, card, zone); if (r) { if (!r.alsoStat && r.tgt) { const b = parseBonus(s); if (b) r.alsoStat = b } return r }
    const st = parseStatic(s, card, zone); if (st) return st;
    if (/^(?:Si .+?, )?Una vez por (?:turno|partida)|^puedes|^(?:Si .+?, )?puedes/i.test(s)) { const a = parseActivated(s, card, zone); if (a) return a }
    if (/^Cuando|^Si |^Mientras|^Una vez/i.test(s)) return { kind: 'manual', trig: 'other', note: true };
    return { kind: 'manual', note: true }
  }


  /* ---------------- fase 3: efectos especiales escritos carta por carta ---------------- */
  const OVR = {
    4: { 0: { kind: 'act', once: 'turn', cost: { c: 'life', n: 3 }, ops: [{ op: 'handReset' }] } },
    6: { 0: { kind: 'act', once: 'turn', ops: [{ op: 'shield', max: 10 }] } },
    7: { 1: { kind: 'repl', repl: 'hand', names: ['Julio Rosas'], optional: true } },
    8: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', cl: 'Sin efecto', max: 6 }] } },
    20: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', max: 12, resMax: 18, back: true, rush: true }] }, 1: { kind: 'auto' } },
    21: { 0: { kind: 'start', once: 'game', cond: { t: 'ownUp' }, optional: true, ops: [{ op: 'reviveSelf' }] } },
    23: { 2: { kind: 'invoke', res: true, ops: [{ op: 'shieldOthers' }] } },
    28: { 1: { kind: 'act', once: 'turn', cost: { c: 'destroyOwn', other: true }, ops: [{ op: 'fallOpp' }] } },
    30: { 1: { kind: 'rule', rule: 'noAtk', cond: null, tgt: { t: 'named', names: ['Takeshi Nazomeita'] } } },
    31: { 2: { kind: 'resMod', mod: { freeLoc: true } } },
    36: { 1: { kind: 'auto' } },
    38: { 1: { kind: 'stat', cond: { t: 'inField', names: ['WolfJak'], side: 'opp' }, tgt: { t: 'self' }, b: { a: 5, d: 0 }, subs: [] }, 2: { kind: 'invoke', res: true, ops: [{ op: 'steal', cl: 'Sin efecto', max: 6 }] } },
    40: { 0: { kind: 'act', once: 'game', cond: { t: 'eqNamed', names: ['Pistola de Cryssis'] }, ops: [{ op: 'destroyOpp', fallen: false, max: 20, anyName: 'Red Glove' }] } },
    41: { 0: { kind: 'onKO', on: 'any', cl: 'Con efecto', optional: true, ops: [{ op: 'targetToMins' }] }, 2: { kind: 'invoke', res: true, optional: true, ops: [{ op: 'oppDiscToMins', cl: 'Con efecto' }] } },
    42: { 2: { kind: 'resMod', mod: { equipFound: true } } },
    51: { 1: { kind: 'auto' } },
    57: { 2: { kind: 'invoke', res: true, ops: [{ op: 'copyAtk' }] } },
    66: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', fallen: true, max: 10 }] } },
    69: { 0: { kind: 'act', once: 'turn', ops: [{ op: 'swap' }] } },
    76: { 0: { kind: 'onSelfDestroyed', optional: true, ops: [{ op: 'destroyOpp', fallen: true }] } },
    81: { 1: { kind: 'onKO', on: 'fall', once: 'turn', optional: true, ops: [{ op: 'freeInvoke', from: ['hand'], spec: { cl: 'Sin efecto', max: 8 } }] } },
    82: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', up: true, max: 12, back: true }] }, 2: { kind: 'invoke', res: true, ops: [{ op: 'protectSelf' }] } },
    83: { 1: { kind: 'act', once: 'game', cond: { t: 'anyFallen' }, ops: [{ op: 'reviveSelf', pay: true }] } },
    93: { 0: { kind: 'onKO', on: 'fall', once: 'turn', ops: [{ op: 'extraAttack' }] } },
    97: { 0: { kind: 'invoke', optional: true, ops: [{ op: 'stealEquip', to: 'pick' }] } },
    100: { 1: { kind: 'onKO', on: 'fall', once: 'turn', optional: true, ops: [{ op: 'bounceTarget' }] } },
    107: { 0: { kind: 'act', once: 'turn', ops: [{ op: 'steal', fallen: true, max: 6 }] } },
    121: { 1: { kind: 'onKO', on: 'fall', cond: { t: 'holderIs', names: ['Lirfis'] }, ops: [{ op: 'oppLife', n: -3 }] } },
    124: { 1: { kind: 'onKO', on: 'fall', ops: [{ op: 'noReTarget' }] } },
    132: { 1: { kind: 'onKO', on: 'fall', cond: { t: 'holderIs', names: ['Caronte'] }, ops: [{ op: 'destroyTarget' }] } },
    136: { 0: { kind: 'onKO', on: 'fall', once: 'turn', ops: [{ op: 'markBonus' }] }, 1: { kind: 'auto' } },
    142: { 1: { kind: 'oppStat', names: ['Espada Fundamental'], b: { a: -5, d: 0 } } },
    150: { 2: { kind: 'resIthar' } },
    159: { 1: { kind: 'rule', rule: 'noFallAtk', tgt: { t: 'holder' } } },
    164: { 2: { kind: 'invoke', res: true, ops: [{ op: 'protectAf', af: 'Blanco' }] } },
    169: { 1: { kind: 'repl', repl: 'fall', self: true, combatOnly: true, once: 'game' } },
    171: { 0: { kind: 'act', once: 'turn', ops: [{ op: 'stealEquip', to: 'self' }] } },
    173: { 1: { kind: 'auto' } },
    184: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', max: 10, back: true, rush: true }] } },
    190: { 1: { kind: 'act', once: 'turn', cost: { c: 'destroyOwn', other: true }, ops: [{ op: 'destroyOpp', maxPaid: true }] } },
    191: { 1: { kind: 'repl', repl: 'hand', names: ['Ladrón de Ordihazaz', 'Sorhem', 'Baguera'], optional: true } },
    198: { 0: { kind: 'onKO', on: 'destroy', cond: { t: 'eqNamed', names: ['Facón del caudillo'] }, ops: [{ op: 'myLife', n: 4 }] } },
    199: { 0: { kind: 'repl', repl: 'hand', self: true, combatOnly: true, notByEq: 'Facón del caudillo' } },
    201: { 0: { kind: 'act', once: 'game', ops: [{ op: 'steal', max: 12, locMax: { names: ['Salamanca do Jarau'], max: 16 } }] }, 1: { kind: 'auto' } },
    207: { 0: { kind: 'redirect', once: 'turn' } },
    211: { 0: { kind: 'saveDestroyed', once: 'turn' } },
    212: { 1: { kind: 'seal' } },
    216: { 1: { kind: 'act', once: 'turn', cond: { t: 'loc', names: ['Mundo onírico'] }, ops: [{ op: 'fallOpp', max: 12 }] } },
    223: { 1: { kind: 'stat', cond: { t: 'holderAf', af: 'Negro' }, tgt: { t: 'holder' }, b: { a: 2, d: 0 }, subs: [] } },
    225: { 1: { kind: 'onKO', on: 'fall', cond: { t: 'eqOther', names: ['Armadura de Kotar'] }, ops: [{ op: 'destroyTarget' }] } },
    226: { 0: { kind: 'auto', immune: true }, 1: { kind: 'act', once: 'turn', ops: [{ op: 'kennAxis' }] } },
  };
  function applyOverrides(cards) {
    for (const c of cards) { const o = OVR[c.id]; if (!o) continue; for (const k in o) { const e = c.E[+k]; if (!e) continue; const keep = { text: e.text, card: e.card, idx: e.idx, zone: e.zone, part: e.part }; for (const p of Object.keys(e)) delete e[p]; Object.assign(e, keep, o[k]) } }
  }
  function init(cards) { CARDS = cards; BY = {}; cards.forEach(c => BY[c.id] = c); cards.forEach(c => c.E = compile(c)); applyOverrides(cards) }
  return { init, norm, nameIs, splitNames, parseBonus, parseCond, SIX, COLW, get BY() { return BY }, get CARDS() { return CARDS } }
})();
if (typeof module !== 'undefined') module.exports = XE;
