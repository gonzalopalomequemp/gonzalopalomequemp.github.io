/* =========================================================
   Fuera de guion en números: panel, «¿Qué me recomendás hoy?» y resumen anual.
   Todo se calcula en el navegador a partir de descubrimientos.js, así que se
   actualiza solo cada vez que se agrega un registro.

   Reglas (también se explican en la página):
   - Registro: cada entrada de descubrimientos.js (una revisión es un registro más).
   - Obra única: misma categoría y mismo título, sin distinguir tildes, mayúsculas ni
     puntuación, e ignorando «(revisión)». Las revisiones siguen en el historial.
   - Promedios: solo con registros valorados (los «Sin valorar» no cuentan como cero).
   - Los números de Notion (n) no se usan para ninguna estadística.
   - Empates: no se desempatan; se muestran todos, en orden alfabético o cronológico.
   ========================================================= */
(function () {
  'use strict';
  const FUENTE = window.DESCUBRIMIENTOS;
  if (!Array.isArray(FUENTE)) return;
  const script = document.currentScript;
  const RAIZ = new URL('../', script ? script.src : location.href).href;
  const RUTAS = window.FDG_RUTAS || {};

  // ---------- Utilidades ----------
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sinTildes = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const num = (n, dec = 0) => n.toLocaleString('es-UY', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const pct = (a, b) => b ? num(100 * a / b, 0) + ' %' : '—';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
  const MES_NUM = Object.assign({ septiembre: 9 }, ...MESES.map((m, i) => ({ [m]: i + 1 })));
  const CATEGORIAS = [['Cine', 'cine'], ['Series', 'series'], ['Música', 'musica'], ['Juegos', 'juegos'], ['Cómics', 'comics'], ['Libros', 'libros']];
  const SLUG = Object.fromEntries(CATEGORIAS);
  const VALORES = { 5: ['🎖️', 'Obra maestra'], 4: ['👍', 'Está buena'], 3: ['😅', 'Meh'], 2: ['👎', 'Mala'], 1: ['💀', 'Pésima'] };
  const claveObra = i => i.tipo + '|' + sinTildes(i.titulo).replace(/\(\s*revision\s*\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const claveAutor = a => sinTildes(a).replace(/\s+/g, ' ').trim();

  // ---------- Registros, en orden cronológico (enero → diciembre) ----------
  const meses = FUENTE.map(m => {
    const [nombre, anio] = [m.mes.replace(/\s*\d{4}\s*$/, '').trim(), +(m.mes.match(/\d{4}/) || [0])[0]];
    return { nombre: m.mes, mes: nombre, anio, num: MES_NUM[sinTildes(nombre)] || 0, clave: `${anio}-${String(MES_NUM[sinTildes(nombre)] || 0).padStart(2, '0')}`, items: m.items };
  }).sort((a, b) => a.clave.localeCompare(b.clave));
  const registros = [];
  meses.forEach(m => m.items.forEach((i, pos) => registros.push({
    tipo: i.tipo, cat: SLUG[i.tipo] || 'otros', titulo: i.titulo, autor: (i.autor || '').trim(), anioObra: String(i.anio || ''),
    aniosObra: (String(i.anio || '').match(/\b(1[89]\d\d|20\d\d)\b/g) || []).map(Number),
    nota: (i.nota >= 1 && i.nota <= 5) ? i.nota : null, resena: !!(i.texto && i.texto.length), texto: i.texto || [],
    mes: m.nombre, mesClave: m.clave, anio: m.anio, pos,
    ruta: RUTAS[`${SLUG[i.tipo]}-${i.n}`] ? `${RAIZ}fuera-de-guion/resenas/${RUTAS[`${SLUG[i.tipo]}-${i.n}`]}/` : '',
    obra: claveObra(i)
  })));
  const anios = [...new Set(meses.map(m => m.anio))].sort();

  // Obras únicas: se agrupan los registros de la misma obra; se conserva el historial.
  function obrasDe(regs) {
    const mapa = new Map();
    regs.forEach(r => { if (!mapa.has(r.obra)) mapa.set(r.obra, []); mapa.get(r.obra).push(r); });
    return [...mapa.values()].map(h => ({ historial: h, ultimo: h[h.length - 1], primero: h[0] }));
  }

  function resumen(regs) {
    const valorados = regs.filter(r => r.nota != null);
    const suma = valorados.reduce((s, r) => s + r.nota, 0);
    const porCat = CATEGORIAS.map(([nombre, cat]) => {
      const rc = regs.filter(r => r.cat === cat), vc = rc.filter(r => r.nota != null);
      return { nombre, cat, registros: rc.length, obras: obrasDe(rc).length, valorados: vc.length,
               promedio: vc.length ? vc.reduce((s, r) => s + r.nota, 0) / vc.length : null, resenas: rc.filter(r => r.resena).length };
    }).filter(c => c.registros);
    const dist = [5, 4, 3, 2, 1].map(v => ({ v, n: regs.filter(r => r.nota === v).length }));
    dist.push({ v: null, n: regs.filter(r => r.nota == null).length });
    const porMes = meses.filter(m => regs.some(r => r.mesClave === m.clave)).map(m => {
      const rm = regs.filter(r => r.mesClave === m.clave);
      return { nombre: m.nombre, corto: m.mes.slice(0, 3).toLowerCase(), clave: m.clave, anio: m.anio, n: rm.length,
               porCat: Object.fromEntries(CATEGORIAS.map(([, c]) => [c, rm.filter(r => r.cat === c).length])) };
    });
    const max = Math.max(0, ...porMes.map(m => m.n));
    // Autores: obras únicas por autor; solo cuentan los registros con autor cargado.
    const autores = new Map();
    obrasDe(regs).forEach(o => {
      const a = o.ultimo.autor; if (!a) return;
      const k = claveAutor(a);
      if (!autores.has(k)) autores.set(k, { nombre: a, obras: [] });
      autores.get(k).obras.push(o.ultimo);
    });
    const recurrentes = [...autores.values()].filter(a => a.obras.length >= 2)
      .sort((a, b) => b.obras.length - a.obras.length || a.nombre.localeCompare(b.nombre, 'es'));
    return {
      registros: regs.length, obras: obrasDe(regs).length, resenas: regs.filter(r => r.resena).length,
      valorados: valorados.length, sinValorar: regs.length - valorados.length,
      promedio: valorados.length ? suma / valorados.length : null,
      maestras: regs.filter(r => r.nota === 5).length,
      obrasMaestras: obrasDe(regs.filter(r => r.nota === 5)),
      conAutor: regs.filter(r => r.autor).length,
      porCat, dist, porMes, max, mesesTop: porMes.filter(m => m.n === max && max > 0), recurrentes
    };
  }

  // ---------- Piezas visuales ----------
  // Barra horizontal: la etiqueta y el valor son texto; la barra solo acompaña.
  function barras(filas, { maximo, titulo, tabla, unidad = '' }) {
    const top = maximo || Math.max(1, ...filas.map(f => f.valor || 0));
    const cuerpo = filas.map(f => `<li class="fila${f.atenuada ? ' atenuada' : ''}">
        <span class="fila-et">${f.etiqueta}</span>
        <span class="fila-barra" aria-hidden="true"><span style="--v:${Math.max(0, (f.valor || 0) / top)}"></span></span>
        <span class="fila-val">${f.texto}</span></li>`).join('');
    return `<ul class="barras" aria-label="${esc(titulo)}">${cuerpo}</ul>${tabla ? tablaDatos(tabla) : ''}`;
  }
  function tablaDatos({ cabeza, filas, nota }) {
    return `<details class="ver-tabla"><summary>Ver los datos en una tabla</summary><div class="tabla-env"><table>
      <thead><tr>${cabeza.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead>
      <tbody>${filas.map(f => `<tr>${f.map((c, k) => k ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody>
      </table></div>${nota ? `<p class="nota-tabla">${nota}</p>` : ''}</details>`;
  }
  // Columnas mensuales en SVG (una sola serie, eje desde cero, valor en tooltip y en tabla).
  function columnas(porMes, id, anchoDisponible) {
    // Se dibuja al ancho real para que el texto quede siempre en 12 px.
    const W = Math.round(Math.max(280, Math.min(1200, anchoDisponible || 640))), H = W < 520 ? 200 : 240, izq = 30, abajo = 30, arriba = 16;
    const max = Math.max(1, ...porMes.map(m => m.n));
    const paso = Math.max(5, Math.ceil(max / 4 / 5) * 5);
    const tope = Math.ceil(max / paso) * paso;
    const ancho = (W - izq) / porMes.length;
    const barra = Math.min(36, ancho * 0.62);
    const y = v => arriba + (H - arriba - abajo) * (1 - v / tope);
    let svg = `<svg class="columnas" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-t" preserveAspectRatio="xMidYMid meet"><title id="${id}-t">Registros por mes: ${porMes.map(m => `${m.nombre}, ${m.n}`).join('; ')}</title>`;
    for (let v = 0; v <= tope; v += paso) svg += `<line class="grilla" x1="${izq}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${izq - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    porMes.forEach((m, k) => {
      const x = izq + ancho * k + (ancho - barra) / 2, alto = Math.max(0, y(0) - y(m.n));
      const r = Math.min(4, alto / 2);
      // Solo las puntas de datos redondeadas; la base queda recta sobre el eje.
      const d = alto > 0 ? `M${x},${y(0)} V${y(m.n) + r} Q${x},${y(m.n)} ${x + r},${y(m.n)} H${x + barra - r} Q${x + barra},${y(m.n)} ${x + barra},${y(m.n) + r} V${y(0)} Z` : '';
      svg += `<g class="col${m.n === max ? ' tope' : ''}" tabindex="0" data-tip="${esc(m.nombre)}: ${m.n} ${m.n === 1 ? 'registro' : 'registros'}">
        <rect class="hit" x="${izq + ancho * k}" y="${arriba}" width="${ancho}" height="${H - arriba - abajo}"/>${d ? `<path d="${d}"/>` : ''}
        ${m.n === max ? `<text class="val" x="${x + barra / 2}" y="${y(m.n) - 6}" text-anchor="middle">${m.n}</text>` : ''}
        <text class="eje" x="${x + barra / 2}" y="${H - 10}" text-anchor="middle">${esc(m.corto)}</text></g>`;
    });
    return svg + `<line class="base" x1="${izq}" x2="${W}" y1="${y(0)}" y2="${y(0)}"/></svg>`;
  }
  // Mini columnas por categoría (múltiplos pequeños: misma escala para todas)
  function multiplos(r) {
    const max = Math.max(1, ...r.porMes.flatMap(m => Object.values(m.porCat)));
    return `<ul class="multiplos">${r.porCat.map(c => `<li><p class="mult-t"><b>${esc(c.nombre)}</b><span>${num(c.registros)}</span></p>
      <span class="mini" aria-hidden="true">${r.porMes.map(m => `<i style="--v:${m.porCat[c.cat] / max}" title="${esc(m.nombre)}: ${m.porCat[c.cat]}"></i>`).join('')}</span>
      <span class="sr">${r.porMes.map(m => `${m.nombre}: ${m.porCat[c.cat]}`).join('; ')}</span></li>`).join('')}</ul>
      <p class="mini-eje" aria-hidden="true"><span>${esc(r.porMes[0] ? r.porMes[0].corto : '')}</span><span>${esc(r.porMes.length ? r.porMes[r.porMes.length - 1].corto : '')}</span></p>`;
  }
  function tooltips(raiz) {
    const tip = document.createElement('div');
    tip.className = 'tip'; tip.hidden = true; tip.setAttribute('role', 'status');
    raiz.appendChild(tip);
    const mostrar = (g, ev) => {
      tip.textContent = g.dataset.tip; tip.hidden = false;
      const caja = raiz.getBoundingClientRect(), r = g.getBoundingClientRect();
      const x = ev && ev.clientX ? ev.clientX : r.left + r.width / 2;
      tip.style.left = Math.min(Math.max(8, x - caja.left - tip.offsetWidth / 2), caja.width - tip.offsetWidth - 8) + 'px';
      tip.style.top = (r.top - caja.top - tip.offsetHeight - 6 + (g.querySelector('path') ? g.querySelector('path').getBoundingClientRect().top - r.top : 0)) + 'px';
    };
    raiz.querySelectorAll('[data-tip]').forEach(g => {
      g.addEventListener('pointerenter', e => mostrar(g, e));
      g.addEventListener('pointermove', e => mostrar(g, e));
      g.addEventListener('focus', () => mostrar(g));
      ['pointerleave', 'blur'].forEach(t => g.addEventListener(t, () => { tip.hidden = true; }));
    });
  }
  const emoji = v => v == null ? '<span class="sin-val">Sin valorar</span>' : `<span class="emo" role="img" aria-label="${VALORES[v][1]}">${VALORES[v][0]}</span>`;
  function tarjetaObra(r, extra) {
    const tit = r.ruta ? `<a href="${r.ruta}">${esc(r.titulo)}</a>` : esc(r.titulo);
    const meta = [r.autor, r.anioObra].filter(Boolean).map(esc).join(' · ');
    return `<li class="obra-fdg${r.ruta ? ' con-enlace' : ''}"><div class="tapa cat-${r.cat}" aria-hidden="true"><span class="tapa-cat">${esc(r.tipo)}</span><span class="tapa-tit">${esc(r.titulo)}</span><span class="tapa-pie">${esc(r.anioObra || r.autor)}</span></div>
      <div class="obra-info"><p class="obra-kicker">${esc(r.tipo)}</p><h3 class="obra-tit">${tit}</h3>${meta ? `<p class="obra-meta">${meta}</p>` : ''}
      <p class="obra-pie">${r.nota ? `<span class="val" role="img" aria-label="Valoración: ${VALORES[r.nota][1]}" title="${VALORES[r.nota][1]}">${VALORES[r.nota][0]}</span>` : '<span class="val sin">Sin valorar</span>'}<span class="obra-mes">${esc(r.mes)}</span>${r.ruta ? '<span class="con-resena">Reseña</span>' : ''}</p>${extra || ''}</div></li>`;
  }
  function listaMaestras(obras) {
    return CATEGORIAS.map(([nombre, cat]) => {
      const g = obras.filter(o => o.ultimo.cat === cat);
      if (!g.length) return '';
      return `<div class="sel-cat"><h4>${esc(nombre)} <span>${g.length}</span></h4><ul>${g.map(o => {
        // Nombre de la obra: el del primer registro (sin «(revisión)»); enlace: la reseña más reciente que exista.
        const r = o.primero, ruta = (o.historial.slice().reverse().find(x => x.ruta) || {}).ruta;
        const meta = [r.autor, r.anioObra].filter(Boolean).map(esc).join(', ');
        return `<li>${ruta ? `<a href="${ruta}">${esc(r.titulo)}</a>` : esc(r.titulo)}${meta ? ` <small>${meta}</small>` : ''}${o.historial.length > 1 ? ` <small class="rev">(${o.historial.length} registros)</small>` : ''}</li>`;
      }).join('')}</ul></div>`;
    }).join('');
  }
  // Corta una lista ordenada en «n», pero sin dejar afuera a nadie empatado con el último.
  const conEmpates = (lista, n) => lista.length <= n ? lista : lista.filter(x => x.obras.length >= lista[n - 1].obras.length);
  const mesesTexto = tops => tops.map(m => m.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1');

  // =================================================== Panel «En números»
  const panel = document.getElementById('panel');
  if (panel) {
    const r = resumen(registros);
    const cifra = (n, et, det, clase) => `<li${clase ? ` class="${clase}"` : ''}><b>${n}</b><span>${et}</span>${det ? `<small>${det}</small>` : ''}</li>`;
    const conEmpate = r.mesesTop.length > 1 ? ` (empate entre ${r.mesesTop.length} meses)` : '';
    let html = `<section class="est-bloque" aria-labelledby="t-cifras"><h2 class="est-h" id="t-cifras">En cifras</h2><ul class="cifras">
      ${cifra(num(r.registros), 'registros', 'cada entrada del cuaderno, revisiones incluidas')}
      ${cifra(num(r.obras), 'obras únicas', r.registros - r.obras ? `${r.registros - r.obras} ${r.registros - r.obras === 1 ? 'revisión' : 'revisiones'} de obras ya registradas` : 'sin revisiones')}
      ${cifra(num(r.resenas), 'reseñas publicadas', pct(r.resenas, r.registros) + ' de los registros')}
      ${cifra(r.promedio != null ? num(r.promedio, 1) : '—', 'valoración promedio', `sobre 5, con ${num(r.valorados)} registros valorados; ${num(r.sinValorar)} sin valorar no cuentan`)}
      ${cifra(pct(r.maestras, r.valorados), 'obras maestras', `${num(r.maestras)} de ${num(r.valorados)} registros valorados`)}
      ${cifra(esc(mesesTexto(r.mesesTop)), 'mes con más registros', `${num(r.max)} registros${conEmpate}`, 'palabra')}
    </ul></section>`;

    html += `<section class="est-bloque" aria-labelledby="t-cat"><h2 class="est-h" id="t-cat">Por categoría</h2>
      ${barras(r.porCat.map(c => ({ etiqueta: esc(c.nombre), valor: c.registros, texto: `${num(c.registros)} <small>${c.obras !== c.registros ? `· ${num(c.obras)} obras` : ''}</small>` })),
        { titulo: 'Registros por categoría', tabla: { cabeza: ['Categoría', 'Registros', 'Obras únicas', 'Reseñas'], filas: r.porCat.map(c => [esc(c.nombre), num(c.registros), num(c.obras), num(c.resenas)]) } })}
    </section>`;

    html += `<section class="est-bloque" aria-labelledby="t-val"><h2 class="est-h" id="t-val">Distribución de valoraciones</h2>
      ${barras(r.dist.map(d => ({ etiqueta: d.v ? `${VALORES[d.v][0]} ${VALORES[d.v][1]}` : 'Sin valorar', valor: d.n, atenuada: d.v == null, texto: `${num(d.n)} <small>${pct(d.n, r.registros)}</small>` })),
        { titulo: 'Registros por valoración', tabla: { cabeza: ['Valoración', 'Registros', '% del total'], filas: r.dist.map(d => [d.v ? `${VALORES[d.v][0]} ${VALORES[d.v][1]}` : 'Sin valorar', num(d.n), pct(d.n, r.registros)]) } })}
    </section>`;

    html += `<section class="est-bloque" aria-labelledby="t-prom"><h2 class="est-h" id="t-prom">Valoración promedio por categoría</h2>
      <p class="est-nota">Escala de 1 (💀) a 5 (🎖️). Solo cuentan los registros valorados.</p>
      ${barras(r.porCat.map(c => ({ etiqueta: esc(c.nombre), valor: c.promedio || 0, texto: c.promedio != null ? `${num(c.promedio, 1)} <small>· ${num(c.valorados)} valorados</small>` : '<small>sin valoraciones</small>' })),
        { maximo: 5, titulo: 'Valoración promedio por categoría, sobre 5', tabla: { cabeza: ['Categoría', 'Promedio', 'Registros valorados', 'Sin valorar'], filas: r.porCat.map(c => [esc(c.nombre), c.promedio != null ? num(c.promedio, 2) : '—', num(c.valorados), num(c.registros - c.valorados)]) } })}
    </section>`;

    html += `<section class="est-bloque ancho" aria-labelledby="t-mes"><h2 class="est-h" id="t-mes">Evolución mensual</h2>
      <p class="est-nota">Registros por mes, de ${esc(r.porMes[0].nombre.toLowerCase())} a ${esc(r.porMes[r.porMes.length - 1].nombre.toLowerCase())}. Pasá el cursor o el foco por una columna para ver el valor.</p>
      <div class="graf">${columnas(r.porMes, 'g-mes', panel.clientWidth - 2 * parseFloat(getComputedStyle(panel).paddingLeft))}</div>
      ${tablaDatos({ cabeza: ['Mes', 'Registros', ...r.porCat.map(c => esc(c.nombre))], filas: r.porMes.map(m => [esc(m.nombre), num(m.n), ...r.porCat.map(c => num(m.porCat[c.cat]))]) })}
      <h3 class="est-sub">Cada categoría, mes a mes</h3><p class="est-nota">Misma escala para todas.</p>${multiplos(r)}
    </section>`;

    html += `<section class="est-bloque" aria-labelledby="t-anio"><h2 class="est-h" id="t-anio">Por año</h2>
      ${barras(anios.map(a => { const n = registros.filter(x => x.anio === a).length; return { etiqueta: String(a), valor: n, texto: `${num(n)} <small>registros</small>` }; }), { titulo: 'Registros por año' })}
      ${anios.length < 2 ? '<p class="est-nota">La comparación entre años aparece cuando haya registros de al menos dos años.</p>' : ''}
      <p class="est-resumenes">${anios.map(a => `<a class="boton linea chico" href="${RAIZ}fuera-de-guion/resumen/${a}/">Resumen ${a}</a>`).join(' ')}</p>
    </section>`;

    if (anios.length >= 2) {
      const porAnio = anios.map(a => ({ a, r: resumen(registros.filter(x => x.anio === a)) }));
      const fila = (et, f) => [et, ...porAnio.map(p => f(p.r))];
      html += `<section class="est-bloque ancho" aria-labelledby="t-comp"><h2 class="est-h" id="t-comp">Comparación entre años</h2>
        <div class="tabla-env"><table><thead><tr><th scope="col">Indicador</th>${porAnio.map(p => `<th scope="col">${p.a}</th>`).join('')}</tr></thead><tbody>
        ${[fila('Registros', x => num(x.registros)), fila('Obras únicas', x => num(x.obras)), fila('Meses con registros', x => num(x.porMes.length)),
           fila('Promedio por mes', x => num(x.registros / Math.max(1, x.porMes.length), 1)), fila('Reseñas publicadas', x => num(x.resenas)),
           fila('Valoración promedio', x => x.promedio != null ? num(x.promedio, 2) : '—'), fila('Obras maestras', x => `${num(x.maestras)} (${pct(x.maestras, x.valorados)})`),
           ...CATEGORIAS.map(([n, c]) => fila(n, x => num((x.porCat.find(k => k.cat === c) || { registros: 0 }).registros)))]
          .map(f => `<tr><th scope="row">${f[0]}</th>${f.slice(1).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div><p class="est-nota">Si un año tiene menos meses registrados, compará el promedio por mes antes que los totales.</p></section>`;
    }

    html += `<section class="est-bloque" aria-labelledby="t-aut"><h2 class="est-h" id="t-aut">Autores y artistas más recurrentes</h2>
      <p class="est-nota">Con al menos dos obras distintas. Solo ${num(r.conAutor)} de ${num(r.registros)} registros tienen autor cargado, así que la lista es parcial. A igual cantidad, orden alfabético.</p>
      ${r.recurrentes.length ? barras(r.recurrentes.map(a => ({ etiqueta: esc(a.nombre), valor: a.obras.length, texto: `${num(a.obras.length)} <small>obras</small>` })),
        { titulo: 'Obras por autor o artista', tabla: { cabeza: ['Autor o artista', 'Obras', 'Títulos'], filas: r.recurrentes.map(a => [esc(a.nombre), num(a.obras.length), a.obras.map(o => esc(o.titulo)).join(', ')]) } })
        : '<p class="est-nota">Todavía no hay autores con más de una obra.</p>'}
    </section>`;

    html += `<section class="est-bloque ancho" aria-labelledby="t-sel"><h2 class="est-h" id="t-sel">Selección anual: las mejor valoradas</h2>
      <p class="est-nota">Todas las obras con 🎖️ de cada año. Están empatadas en la valoración más alta, así que no hay un orden entre ellas: van por categoría y en el orden en que las fui viendo.</p>
      ${anios.slice().reverse().map(a => { const ra = resumen(registros.filter(x => x.anio === a)); return `<h3 class="est-sub">${a} <span>${num(ra.obrasMaestras.length)} obras</span></h3><div class="seleccion">${listaMaestras(ra.obrasMaestras)}</div>`; }).join('')}
    </section>`;

    panel.innerHTML = html;
    panel.querySelectorAll('.graf').forEach(tooltips);
    const act = document.getElementById('actualizado');
    if (act) act.textContent = `Datos al día con el cuaderno: último mes registrado, ${meses[meses.length - 1].nombre.toLowerCase()}.`;
  }

  // =================================================== ¿Qué me recomendás hoy?
  const form = document.getElementById('recomendador');
  if (form) {
    const salida = document.getElementById('recomendacion');
    const cuenta = document.getElementById('opciones');
    // Una opción por obra (las revisiones no duplican chances); se muestra su registro más reciente.
    const candidatas = obrasDe(registros.filter(r => r.nota === 4 || r.nota === 5)).map(o => o.ultimo);
    const sel = form.elements;
    const aniosObra = [...new Set(candidatas.flatMap(c => c.aniosObra))].sort((a, b) => b - a);
    sel.anio.insertAdjacentHTML('beforeend', aniosObra.map(a => `<option value="${a}">${a}</option>`).join(''));
    sel.categoria.insertAdjacentHTML('beforeend', CATEGORIAS.filter(([, c]) => candidatas.some(x => x.cat === c)).map(([n, c]) => `<option value="${c}">${esc(n)}</option>`).join(''));
    const p = new URLSearchParams(location.search);
    ['categoria', 'anio', 'valoracion', 'resena'].forEach(k => { const v = p.get(k); if (v && [...sel[k].options].some(o => o.value === v)) sel[k].value = v; });
    let ultima = null;
    try { ultima = sessionStorage.getItem('fdg-ultima'); } catch (e) { /* sin almacenamiento */ }

    const pozo = () => candidatas.filter(c =>
      (!sel.categoria.value || c.cat === sel.categoria.value) &&
      (!sel.anio.value || c.aniosObra.includes(+sel.anio.value)) &&
      (!sel.valoracion.value || String(c.nota) === sel.valoracion.value) &&
      (!sel.resena.value || (sel.resena.value === 'con' ? c.resena : !c.resena)));
    function contar() {
      const n = pozo().length;
      cuenta.textContent = n ? `${n} ${n === 1 ? 'obra posible' : 'obras posibles'} con estos filtros.` : 'Ninguna obra cumple estos filtros. Probá con menos.';
      const q = new URLSearchParams();
      ['categoria', 'anio', 'valoracion', 'resena'].forEach(k => { if (sel[k].value) q.set(k, sel[k].value); });
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
      return n;
    }
    form.addEventListener('change', contar);
    form.addEventListener('submit', e => {
      e.preventDefault();
      let opciones = pozo();
      if (!opciones.length) { salida.innerHTML = ''; contar(); return; }
      // No repetir la última recomendación si hay alternativas.
      if (opciones.length > 1) opciones = opciones.filter(o => o.obra !== ultima);
      const r = opciones[Math.floor(Math.random() * opciones.length)];
      ultima = r.obra;
      try { sessionStorage.setItem('fdg-ultima', ultima); } catch (err) { /* sin almacenamiento */ }
      const extracto = r.texto.length ? `<p class="extracto">${esc(r.texto[0].length > 260 ? r.texto[0].slice(0, 260).replace(/\s+\S*$/, '') + '…' : r.texto[0])}</p>` : '';
      salida.innerHTML = `<p class="fdg-rot">Hoy te recomiendo</p><ul class="obras">${tarjetaObra(r, extracto + (r.ruta ? `<p><a class="boton chico" href="${r.ruta}">Leer la reseña</a></p>` : ''))}</ul>`;
      form.querySelector('button[type="submit"]').textContent = 'Recomendame otra';
      const t = salida.querySelector('.obra-tit');
      if (t) { t.tabIndex = -1; t.focus(); }
    });
    form.addEventListener('reset', () => setTimeout(() => { salida.innerHTML = ''; contar(); }, 0));
    form.hidden = false;
    contar();
  }

  // =================================================== Resumen anual
  const anual = document.getElementById('resumen-anual');
  if (anual) {
    const a = +anual.dataset.anio;
    const regs = registros.filter(x => x.anio === a);
    if (!regs.length) { anual.innerHTML = `<p class="fdg-txt">Todavía no hay registros de ${a}.</p>`; return; }
    const r = resumen(regs);
    const conPromedio = r.porCat.filter(c => c.promedio != null);
    const mejor = Math.max(...conPromedio.map(c => c.promedio));
    const mejores = conPromedio.filter(c => c.promedio === mejor);
    const masVista = Math.max(...r.porCat.map(c => c.registros));
    const masVistas = r.porCat.filter(c => c.registros === masVista);
    const lista = arr => arr.map(c => c.nombre.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' y $1');
    const ultimo = r.porMes[r.porMes.length - 1];
    const enCurso = ultimo && ultimo.clave.endsWith('-12') ? '' : ` (hasta ${ultimo.nombre.toLowerCase()})`;
    anual.innerHTML = `
      <p class="ra-lead">En ${a}${enCurso} registré <b>${num(r.registros)}</b> descubrimientos (${num(r.obras)} obras distintas) y escribí <b>${num(r.resenas)}</b> reseñas.
        ${esc(lista(masVistas)).replace(/^./, c => c.toUpperCase())} ${masVistas.length > 1 ? 'fueron las categorías' : 'fue la categoría'} con más registros (${num(masVista)}),
        y ${esc(mesesTexto(r.mesesTop).toLowerCase())} ${r.mesesTop.length > 1 ? 'fueron los meses' : 'fue el mes'} más ${r.mesesTop.length > 1 ? 'intensos' : 'intenso'}, con ${num(r.max)}.</p>
      <ul class="cifras ra-cifras">
        <li><b>${num(r.registros)}</b><span>registros</span></li>
        <li><b>${num(r.resenas)}</b><span>reseñas</span></li>
        <li><b>${num(r.maestras)}</b><span>obras maestras</span><small>${pct(r.maestras, r.valorados)} de lo valorado</small></li>
        <li><b>${r.promedio != null ? num(r.promedio, 1) : '—'}</b><span>valoración promedio</span><small>sobre 5</small></li>
      </ul>
      <section class="ra-bloque" aria-labelledby="ra-cat"><h2 class="est-h" id="ra-cat">Lo que más consumí</h2>
        ${barras(r.porCat.map(c => ({ etiqueta: esc(c.nombre), valor: c.registros, texto: num(c.registros) })), { titulo: `Registros por categoría en ${a}` })}
        ${mejores.length ? `<p class="est-nota">Mejor valorada en promedio: ${esc(lista(mejores))} (${num(mejor, 1)} sobre 5${mejores.length > 1 ? ', empatadas' : ''}).</p>` : ''}
      </section>
      <section class="ra-bloque" aria-labelledby="ra-mes"><h2 class="est-h" id="ra-mes">Mes a mes</h2><div class="graf">${columnas(r.porMes, 'g-ra', anual.clientWidth)}</div>
        ${tablaDatos({ cabeza: ['Mes', 'Registros'], filas: r.porMes.map(m => [esc(m.nombre), num(m.n)]) })}</section>
      <section class="ra-bloque" aria-labelledby="ra-sel"><h2 class="est-h" id="ra-sel">Las obras maestras de ${a}</h2>
        <p class="est-nota">Las ${num(r.obrasMaestras.length)} obras con 🎖️, sin orden entre ellas: van por categoría y en el orden en que las fui viendo.</p>
        <div class="seleccion">${listaMaestras(r.obrasMaestras)}</div></section>
      ${r.recurrentes.length ? `<section class="ra-bloque" aria-labelledby="ra-aut"><h2 class="est-h" id="ra-aut">Los que más volvieron</h2>
        <p class="est-nota">Autores y artistas con más de una obra en ${a} (entre los registros que tienen autor). A igual cantidad, orden alfabético.</p>
        <ul class="ra-autores">${conEmpates(r.recurrentes, 8).map(x => `<li><b>${esc(x.nombre)}</b> <span>${num(x.obras.length)} obras</span></li>`).join('')}</ul></section>` : ''}`;
    anual.querySelectorAll('.graf').forEach(tooltips);
  }
})();
