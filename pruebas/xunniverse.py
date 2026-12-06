"""Regresión de Xunniverse (/xunniverse/), sin modificar el juego: lo usa como una persona
(y usa su motor para partidas IA contra IA con semillas fijas).

    python3 pruebas/xunniverse.py
    PRUEBAS_URL=http://127.0.0.1:8800/ python3 pruebas/xunniverse.py --referencia   # crea una referencia nueva
    python3 pruebas/xunniverse.py --probar-parche-reanudar   # diagnóstico de «reanudar» con y sin la solución propuesta

Compara con pruebas/referencias/xunniverse_referencia.json, generada con la versión original del juego (ee9f115).
El multijugador se prueba en modo local (?local=1: dos pestañas del mismo navegador); el multijugador real por
internet necesita dos dispositivos (ver pruebas/LEEME.md, «Multijugador en dos dispositivos»).
"""
import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

SEMILLA = """(()=>{let s=%d>>>0;Math.random=function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();"""
REFERENCIA = entorno.PRUEBAS / "referencias" / "xunniverse_referencia.json"
CARGADO = "typeof XE!=='undefined' && XE.BY && Object.keys(XE.BY).length>200"


def B():
    return entorno.base() + "xunniverse/"


def errores_de(pg, lista):
    pg.on("pageerror", lambda e: lista.append("pageerror: " + str(e)[:200]))
    pg.on("console", lambda m: lista.append("console: " + m.text[:200]) if m.type == "error" and not any(
        x in m.text.lower() for x in ("mqtt", "websocket", "failed to load resource", "fonts.googleapis")) else None)


def sin_capas(pg):
    pg.evaluate("document.querySelectorAll('.xv-guia-capa').forEach(e=>e.remove())")  # capas de ayuda, si existen


def abrir(pg, sufijo=""):
    pg.goto(B() + sufijo, wait_until="networkidle")
    pg.wait_for_function(CARGADO)


# ------------------------------------------------------------------ 1. motor: IA contra IA
def motor(b):
    out = []
    for semilla in range(1, 13):
        ctx = b.new_context()
        ctx.add_init_script(SEMILLA % semilla)
        pg = ctx.new_page(); err = []; errores_de(pg, err)
        abrir(pg)
        pg.wait_for_function("typeof XBot!=='undefined'")
        res = pg.evaluate("""() => new Promise(fin => {
          const log=[]; let turnos=0, ganador=null;
          const mk=(n)=>new XBot.Bot(n, m=>{ if(m.t==='log') log.push(m.text); if(m.t==='pass') turnos++;
              if(m.t==='over' && !ganador){ ganador = n==='A'?'B':'A'; }
              const otro = n==='A'?b2:b1; setTimeout(()=>otro.receive(JSON.parse(JSON.stringify(m))),0) }, {delay:0});
          const b1=mk('A'), b2=mk('B');
          b1.receive({t:'start', guestFirst:true}); b2.receive({t:'start', guestFirst:false});
          const t0=Date.now();
          const chk=setInterval(()=>{ if(ganador || turnos>160 || Date.now()-t0>25000){ clearInterval(chk); b1.stop(); b2.stop();
             fin({ganador, turnos, lineas:log.length, huella:log.join('\\n')}) } },50);
        })""")
        res["huella"] = hashlib.sha1(res["huella"].encode()).hexdigest()[:12]
        res["errores"] = err[:3]
        out.append(res)
        ctx.close()
    return out


# ------------------------------------------------------------------ 2. partida contra Kotar desde la interfaz
def contra_kotar(b, semilla=7, turnos_max=8, limite_s=120):
    ctx = b.new_context(viewport={"width": 1366, "height": 800})
    ctx.add_init_script(SEMILLA % semilla)
    pg = ctx.new_page(); err = []; errores_de(pg, err)
    abrir(pg)
    pg.evaluate("localStorage.clear()")
    abrir(pg)
    sin_capas(pg)
    pg.fill("#inName", "Prueba")
    pg.click("#btnAI")
    pg.wait_for_selector("#game:not(.hidden)", timeout=15000)
    propios, t0 = 0, time.time()
    while propios < turnos_max and time.time() - t0 < limite_s:
        if pg.evaluate("G.over"):
            break
        if pg.evaluate("!document.getElementById('modal').classList.contains('hidden')"):
            if pg.query_selector("#pkOk") and pg.is_visible("#pkOk"):
                need = max(1, pg.evaluate("G.P.hand.length-6"))
                for card in pg.query_selector_all("#mBody .grid .card")[:need]:
                    card.click()
                pg.click("#pkOk")
            else:
                boton = pg.query_selector("#mBody .acts .main") or pg.query_selector("#mBody .acts button")
                if boton:
                    boton.click()
            pg.wait_for_timeout(200)
            continue
        if pg.evaluate("G.myTurn"):
            pg.evaluate("()=>{ const c=G.P.hand.find(x=>!XR.canMineral(G.P,x,true)); if(c){ act(()=>doMineral(c)) } }")
            pg.wait_for_timeout(300)
            pg.click("#btnEnd")
            propios += 1
        pg.wait_for_timeout(400)
    res = {"turnos_propios": propios, "turno": pg.evaluate("G.P.turn.n"), "lineas_de_registro": pg.evaluate("document.querySelectorAll('#log > div').length"),
           "termino": pg.evaluate("G.over"), "errores": err[:5]}
    ctx.close()
    return res


# ------------------------------------------------------------------ 3. multijugador local (dos pestañas)
def multijugador(b):
    ctx = b.new_context(viewport={"width": 1280, "height": 800})
    a = ctx.new_page(); c = ctx.new_page(); err = []; errores_de(a, err); errores_de(c, err)
    for p in (a, c):
        abrir(p, "?local=1"); sin_capas(p)
    a.evaluate("localStorage.clear()")
    a.fill("#inName", "Ana"); a.click("#btnCreate"); a.wait_for_timeout(300)
    codigo = a.evaluate("G.code")
    c.fill("#inName", "Beto"); c.fill("#inCode", codigo); c.click("#btnJoin")
    a.wait_for_selector("#game:not(.hidden)", timeout=10000); c.wait_for_selector("#game:not(.hidden)", timeout=10000)
    a.wait_for_timeout(500)
    res = {"codigo": codigo, "turnos": []}
    for _ in range(6):
        quien = a if a.evaluate("G.myTurn") else c if c.evaluate("G.myTurn") else None
        if not quien:
            a.wait_for_timeout(500); continue
        n = quien.evaluate("G.P.turn.n")
        quien.evaluate("()=>{ const c=G.P.hand.find(x=>!XR.canMineral(G.P,x,true)); if(c){ act(()=>doMineral(c)) } }"); quien.wait_for_timeout(300)
        quien.click("#btnEnd"); quien.wait_for_timeout(600)
        for p in (a, c):
            if not p.evaluate("document.getElementById('modal').classList.contains('hidden')") and p.query_selector("#pkOk"):
                for card in p.query_selector_all("#mBody .grid .card")[:max(1, p.evaluate("G.P.hand.length-6"))]:
                    card.click()
                p.click("#pkOk"); p.wait_for_timeout(300)
        otro = c if quien is a else a
        res["turnos"].append({"n": n, "el_otro_ve_minerales": otro.evaluate("G.O ? G.O.mins.length : -1"), "minerales_reales": quien.evaluate("G.P.mins.length"),
                              "el_otro_ve_mano": otro.evaluate("G.O ? G.O.hand : -1"), "mano_real": quien.evaluate("G.P.hand.length"),
                              "ahora_juega_el_otro": otro.evaluate("G.myTurn")})
    a.fill("#chatIn", "hola"); a.press("#chatIn", "Enter"); c.wait_for_timeout(400)
    res["chat_llega"] = "hola" in c.inner_text("#log")
    res["guardada_en_navegador"] = bool(c.evaluate(f"localStorage.getItem('xv_game_{codigo}')"))
    res["errores"] = err[:5]
    ctx.close()
    return res


# ------------------------------------------------------------------ 4. constructor de mazos y enlace de invitación
def constructor(b):
    ctx = b.new_context(); pg = ctx.new_page(); err = []; errores_de(pg, err)
    abrir(pg)
    pg.evaluate("localStorage.clear()")
    abrir(pg); sin_capas(pg)
    pg.click("#btnBuilder"); pg.click("#bRandom"); pg.fill("#bName", "Prueba"); pg.click("#bSave")
    n = pg.inner_text("#dCount")
    pg.click("#bCode"); codigo = pg.input_value("#codeTa"); pg.click("#mBody .acts .ghost")
    pg.click("#bNew"); pg.click("#bCode"); pg.fill("#codeTa", codigo); pg.click("#codeLoad")
    recargado = pg.inner_text("#dCount")
    pg.click("#bBack")
    opciones = pg.evaluate("[...document.querySelectorAll('#selDeck option')].map(o=>o.textContent)")
    guardado = pg.evaluate("JSON.parse(localStorage.getItem('xv_decks'))")
    p2 = ctx.new_page(); abrir(p2, "?sala=abcde")
    sala = p2.input_value("#inCode")
    ctx.close()
    return {"cartas_al_guardar": n, "codigo_recarga": recargado, "opciones": opciones,
            "forma_guardada": [sorted(d.keys()) for d in guardado], "cantidad_ids": [len(d["ids"]) for d in guardado],
            "sala_desde_enlace": sala, "errores": err[:3]}


# ------------------------------------------------------------------ 5. reanudar (diagnóstico de la fase 2A)
def reanudar(b, parche=False):
    """El invitado recarga y vuelve a entrar con el mismo nombre y código: ¿vuelve a la mesa?
    Un tercer «oyente» registra los mensajes de la sala (BroadcastChannel del modo local)."""
    ctx = b.new_context(viewport={"width": 1280, "height": 800})
    a = ctx.new_page(); c = ctx.new_page()
    for p in (a, c):
        abrir(p, "?local=1"); sin_capas(p)
    a.evaluate("localStorage.clear()")
    a.fill("#inName", "Ana"); a.click("#btnCreate"); a.wait_for_timeout(300)
    codigo = a.evaluate("G.code")
    oyente = ctx.new_page(); oyente.goto(B() + "?local=1", wait_until="networkidle")
    oyente.evaluate("c=>{window.__log=[];const bc=new BroadcastChannel('xv-'+c);bc.onmessage=e=>window.__log.push(e.data.t+(e.data.saved!==undefined?'(saved='+e.data.saved+')':''))}", codigo)
    c.fill("#inName", "Beto"); c.fill("#inCode", codigo); c.click("#btnJoin")
    a.wait_for_selector("#game:not(.hidden)"); c.wait_for_selector("#game:not(.hidden)"); a.wait_for_timeout(600)
    for _ in range(2):
        q = a if a.evaluate("G.myTurn") else c
        q.click("#btnEnd"); q.wait_for_timeout(700)
        for p in (a, c):
            if p.query_selector("#pkOk") and p.is_visible("#pkOk"):
                for card in p.query_selector_all("#mBody .grid .card")[:2]:
                    card.click()
                p.click("#pkOk"); p.wait_for_timeout(300)
    if parche:
        # Prueba de la PROPUESTA de solución, solo en la memoria del navegador (no cambia ningún archivo del juego):
        # el anfitrión responde «resume» cuando un invitado con partida guardada vuelve a saludar.
        a.evaluate("""()=>{ const orig = window.handle; window.handle = async m => {
            if (m.t==='hello' && G.role==='host' && G.handshake && G.started && m.saved) { G.opName=m.name; NET.send({t:'resume'}); sync(); return }
            return orig(m) } }""")
    oyente.evaluate("window.__log=[]")
    # En modo local las dos pestañas comparten localStorage y la misma clave xv_game_<código>: se vuelve a guardar
    # la partida del invitado justo antes de recargar. En dos dispositivos reales no hace falta.
    c.evaluate("persist()")
    c.reload(wait_until="networkidle"); c.wait_for_function(CARGADO); sin_capas(c)
    c.fill("#inName", "Beto"); c.fill("#inCode", codigo); c.click("#btnJoin"); c.wait_for_timeout(2500)
    res = {"en_la_mesa": c.is_visible("#game"), "datos_recuperados": c.evaluate("G.resumed"), "mensajes": oyente.evaluate("window.__log")}
    ctx.close()
    return res


def main():
    sync_playwright = entorno.playwright()
    if "--probar-parche-reanudar" in sys.argv:
        with sync_playwright() as p:
            b = p.chromium.launch()
            print("sin parche:", reanudar(b))
            print("con el parche propuesto (solo en memoria):", reanudar(b, parche=True))
            b.close()
        return 0
    if "--referencia" in sys.argv:
        with sync_playwright() as p:
            b = p.chromium.launch()
            ref = {"_origen": f"Generada con --referencia contra {entorno.base()}", "motor": motor(b), "constructor": constructor(b)}
            b.close()
        REFERENCIA.parent.mkdir(parents=True, exist_ok=True)
        REFERENCIA.write_text(json.dumps(ref, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"referencia escrita en {REFERENCIA.relative_to(entorno.RAIZ)}")
        return 0
    r = entorno.Resultado("xunniverse")
    ref = json.loads(REFERENCIA.read_text(encoding="utf-8")) if REFERENCIA.exists() else None
    with sync_playwright() as p:
        b = p.chromium.launch()
        m = motor(b)
        r.ok("motor: 12 partidas IA contra IA sin errores y con ganador", all(x["ganador"] and not x["errores"] for x in m),
             str([x["errores"] for x in m if x["errores"]][:2]))
        if ref:
            iguales = sum(x["huella"] == y["huella"] for x, y in zip(ref["motor"], m))
            r.observacion("motor: partidas idénticas a la referencia de la versión original",
                          f"{iguales}/12 (la IA no es del todo determinista aun con semilla: el motor no cambió, ver md5 en el informe)")
        k = contra_kotar(b)
        r.ok("partida contra Kotar desde la interfaz: avanza turnos sin errores", k["turnos_propios"] >= 3 and not k["errores"], json.dumps(k, ensure_ascii=False)[:200])
        mp = multijugador(b)
        r.ok("multijugador local: los turnos se sincronizan", len(mp["turnos"]) >= 4 and all(
            t["el_otro_ve_minerales"] == t["minerales_reales"] and t["el_otro_ve_mano"] == t["mano_real"] and t["ahora_juega_el_otro"] for t in mp["turnos"]))
        r.ok("multijugador local: el chat llega y la partida se guarda", mp["chat_llega"] and mp["guardada_en_navegador"] and not mp["errores"], str(mp["errores"][:2]))
        cons = constructor(b)
        if ref:
            r.ok("constructor de mazos: igual que en la versión original", {k2: v for k2, v in cons.items() if k2 != "errores"} ==
                 {k2: v for k2, v in ref["constructor"].items() if k2 != "errores"}, json.dumps(cons, ensure_ascii=False)[:200])
        else:
            r.aviso("constructor de mazos", "sin referencia para comparar")
        re_ = reanudar(b)
        r.datos = {"motor": m, "kotar": k, "multijugador": mp, "constructor": cons, "reanudar": re_}
        if re_["en_la_mesa"]:
            r.ok("reanudar: el invitado vuelve a la mesa al reingresar", True)
        else:
            r.observacion("reanudar: FALLA CONOCIDA (ya estaba en la versión original)",
                          f"el invitado recupera sus datos ({re_['datos_recuperados']}) pero no vuelve a la mesa; mensajes en la sala: {re_['mensajes']}. "
                          "Diagnóstico y propuesta en FASE_2A_CONSOLIDACION_TECNICA.md")
        r.aviso("multijugador real por internet (brokers MQTT públicos)", "necesita dos dispositivos con internet: ver pruebas/LEEME.md")
        b.close()
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
