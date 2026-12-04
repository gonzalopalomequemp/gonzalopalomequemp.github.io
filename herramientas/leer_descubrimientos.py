"""Lee descubrimientos.js (el archivo que editás a mano) sin modificarlo.

El archivo es JavaScript, no JSON: claves sin comillas, comillas simples,
comas al final y comentarios. Este lector entiende exactamente ese formato
y devuelve las mismas listas y diccionarios que ve el navegador.
"""
from pathlib import Path


class ErrorDeFormato(ValueError):
    pass


def _parsear(texto):
    i, n = 0, len(texto)

    def saltar():
        nonlocal i
        while i < n:
            c = texto[i]
            if c in " \t\r\n":
                i += 1
            elif texto.startswith("//", i):
                fin = texto.find("\n", i)
                i = n if fin < 0 else fin + 1
            elif texto.startswith("/*", i):
                fin = texto.find("*/", i + 2)
                if fin < 0:
                    raise ErrorDeFormato("Comentario /* sin cerrar")
                i = fin + 2
            else:
                break

    def error(msj):
        linea = texto.count("\n", 0, i) + 1
        raise ErrorDeFormato(f"{msj} (línea {linea} de descubrimientos.js)")

    def cadena():
        nonlocal i
        comilla = texto[i]
        i += 1
        partes = []
        escapes = {"n": "\n", "t": "\t", "r": "\r", "\\": "\\", "'": "'", '"': '"', "/": "/", "`": "`"}
        while i < n:
            c = texto[i]
            if c == "\\":
                sig = texto[i + 1]
                if sig == "u":
                    partes.append(chr(int(texto[i + 2:i + 6], 16)))
                    i += 6
                    continue
                if sig == "\n":
                    i += 2
                    continue
                partes.append(escapes.get(sig, sig))
                i += 2
                continue
            if c == comilla:
                i += 1
                return "".join(partes)
            if c == "\n" and comilla != "`":
                error("Texto sin cerrar")
            partes.append(c)
            i += 1
        error("Texto sin cerrar")

    def valor():
        nonlocal i
        saltar()
        if i >= n:
            error("Fin inesperado")
        c = texto[i]
        if c == "{":
            i += 1
            obj = {}
            while True:
                saltar()
                if texto[i] == "}":
                    i += 1
                    return obj
                if texto[i] in "'\"":
                    clave = cadena()
                else:
                    ini = i
                    while i < n and (texto[i].isalnum() or texto[i] in "_$"):
                        i += 1
                    clave = texto[ini:i]
                    if not clave:
                        error("Se esperaba un nombre de campo")
                saltar()
                if texto[i] != ":":
                    error(f"Falta ':' después de '{clave}'")
                i += 1
                obj[clave] = valor()
                saltar()
                if texto[i] == ",":
                    i += 1
                elif texto[i] != "}":
                    error("Falta una coma o '}'")
        if c == "[":
            i += 1
            lista = []
            while True:
                saltar()
                if texto[i] == "]":
                    i += 1
                    return lista
                lista.append(valor())
                saltar()
                if texto[i] == ",":
                    i += 1
                elif texto[i] != "]":
                    error("Falta una coma o ']'")
        if c in "'\"`":
            return cadena()
        for palabra, v in (("null", None), ("true", True), ("false", False), ("undefined", None)):
            if texto.startswith(palabra, i):
                i += len(palabra)
                return v
        ini = i
        while i < n and (texto[i].isdigit() or texto[i] in "+-.eE"):
            i += 1
        num = texto[ini:i]
        if not num:
            error(f"Valor no reconocido: {texto[i:i + 20]!r}")
        return float(num) if any(x in num for x in ".eE") else int(num)

    inicio = texto.find("window.DESCUBRIMIENTOS")
    if inicio < 0:
        raise ErrorDeFormato("No encontré 'window.DESCUBRIMIENTOS' en descubrimientos.js")
    i = texto.index("=", inicio) + 1
    datos = valor()
    return datos


def leer(ruta):
    return _parsear(Path(ruta).read_text(encoding="utf-8"))
