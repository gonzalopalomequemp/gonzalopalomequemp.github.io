"""Mediciones con Lighthouse (rendimiento, accesibilidad, buenas prácticas, SEO y CLS), varias corridas por página.

    python3 pruebas/lighthouse.py                                  # páginas por defecto, 3 corridas, móvil y escritorio
    python3 pruebas/lighthouse.py --corridas 1 universo/cartas/    # páginas elegidas
    PRUEBAS_URL=https://…/ python3 pruebas/lighthouse.py           # contra una vista previa publicada

Necesita: cd pruebas && npm install   (instala Lighthouse) y el Chromium de Playwright.
Las cifras de tiempo son simuladas y varían entre corridas. Contra el servidor local no hay compresión
ni caché (GitHub Pages sí las tiene): esas recomendaciones de Lighthouse no aplican al sitio publicado.
Criterio de aprobación: CLS < 0,1 en todas las corridas y accesibilidad ≥ 95.
"""
import json
import os
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import entorno  # noqa: E402

POR_DEFECTO = ["", "obra/hojeos/", "fuera-de-guion/", "fuera-de-guion/catalogo/", "fuera-de-guion/en-numeros/",
               "fuera-de-guion/recomendame/", "universo/", "universo/cartas/", "universo/mapa/", "laboratorio/escaleta/", "sobre-mi/"]
METRICAS = ("P", "A", "BP", "SEO", "LCP_s", "CLS", "TBT_ms", "KB")


def medir(lh, url, disp, env):
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as f:
        salida = f.name
    cmd = [str(lh), url, "--quiet", "--output=json", f"--output-path={salida}",
           "--only-categories=performance,accessibility,best-practices,seo",
           "--chrome-flags=--headless=new --no-sandbox"] + (["--preset=desktop"] if disp == "desktop" else [])
    try:
        subprocess.run(cmd, env=env, capture_output=True, timeout=240)
        j = json.loads(Path(salida).read_text(encoding="utf-8"))
        a, c = j["audits"], j["categories"]
        culp = [(it.get("node") or {}).get("selector", "")[:70] for it in a.get("layout-shifts", {}).get("details", {}).get("items", [])][:2]
        return {"P": round(c["performance"]["score"] * 100), "A": round(c["accessibility"]["score"] * 100),
                "BP": round(c["best-practices"]["score"] * 100), "SEO": round(c["seo"]["score"] * 100),
                "LCP_s": round(a["largest-contentful-paint"]["numericValue"] / 1000, 2),
                "CLS": round(a["cumulative-layout-shift"]["numericValue"], 3), "TBT_ms": round(a["total-blocking-time"]["numericValue"]),
                "KB": round(a["total-byte-weight"]["numericValue"] / 1024), "CLS_elementos": culp}
    except Exception as ex:  # noqa: BLE001
        return {"error": str(ex)[:120]}
    finally:
        Path(salida).unlink(missing_ok=True)


def main():
    args = list(sys.argv[1:])
    corridas = 3
    if "--corridas" in args:
        i = args.index("--corridas")
        corridas = int(args[i + 1])
        del args[i:i + 2]
    urls = args or POR_DEFECTO
    lh = entorno.PRUEBAS / "node_modules" / ".bin" / "lighthouse"
    r = entorno.Resultado("lighthouse")
    if not lh.exists():
        r.aviso("Lighthouse", "no instalado: cd pruebas && npm install")
        return r.fin()
    with entorno.playwright()() as p:
        chrome = p.chromium.executable_path
    env = dict(os.environ, CHROME_PATH=chrome)
    base = entorno.base()
    tabla = {}
    for u in urls:
        for disp in ("mobile", "desktop"):
            medidas = [medir(lh, base + u, disp, env) for _ in range(corridas)]
            tabla[f"{u or '/'} {disp}"] = medidas
            buenas = [m for m in medidas if "error" not in m]
            if not r.ok(f"{u or '/'} ({disp}): Lighthouse corrió", bool(buenas), str(medidas[:1])):
                continue
            cls = [m["CLS"] for m in buenas]
            r.ok(f"{u or '/'} ({disp}): CLS < 0,1 en {len(buenas)} corridas", max(cls) < 0.1, f"CLS {cls} {buenas[0]['CLS_elementos']}")
            r.ok(f"{u or '/'} ({disp}): accesibilidad ≥ 95", min(m["A"] for m in buenas) >= 95, str([m["A"] for m in buenas]))
            med = {k: statistics.median(m[k] for m in buenas) for k in METRICAS}
            print(f"     mediana: P{med['P']:.0f} A{med['A']:.0f} BP{med['BP']:.0f} SEO{med['SEO']:.0f} · LCP {med['LCP_s']} s"
                  f" · CLS {med['CLS']} · TBT {med['TBT_ms']:.0f} ms · {med['KB']:.0f} KB")
    r.datos = {"corridas": corridas, "mediciones": tabla}
    return r.fin()


if __name__ == "__main__":
    sys.exit(main())
