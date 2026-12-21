"""Convierte el Excel de mercados (hojas omie, ssaa, ttf) en data/datos.js para la web.

Uso:
    python scripts/actualizar_datos.py "ruta/OMIE mercados energeticos.xlsx"

Solo lee el Excel; nunca lo modifica.
"""
import datetime as dt
import json
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

SALIDA = Path(__file__).resolve().parent.parent / "data" / "datos.js"


def a_fecha(valor):
    """La columna FECHA mezcla texto d/m/aaaa y fechas reales de Excel."""
    if isinstance(valor, dt.datetime):
        return valor.date()
    if isinstance(valor, dt.date):
        return valor
    if isinstance(valor, str):
        d, m, a = (int(x) for x in valor.strip().split("/"))
        return dt.date(a, m, d)
    if isinstance(valor, (int, float)):  # número de serie de Excel
        return dt.date(1899, 12, 30) + dt.timedelta(days=int(valor))
    raise ValueError(f"Fecha no reconocida: {valor!r}")


def media(lista):
    return round(sum(lista) / len(lista), 3) if lista else None


def filas(hoja, columnas):
    for fila in hoja.iter_rows(min_row=2, max_col=columnas, values_only=True):
        if fila[0] is None or fila[-1] is None:
            continue
        yield fila


def agrupar(registros, clave):
    grupos = defaultdict(list)
    for fecha, *resto in registros:
        grupos[clave(fecha, *resto)].append(resto[-1])
    return {k: media(v) for k, v in sorted(grupos.items())}


def main(ruta_excel):
    libro = openpyxl.load_workbook(ruta_excel, read_only=True, data_only=True)

    omie = [(a_fecha(f), int(h), float(p)) for f, h, p in filas(libro["omie"], 3)]
    ssaa = [(a_fecha(f), float(v)) for f, v in filas(libro["ssaa"], 2)]
    ttf = [(a_fecha(f), float(v)) for f, v in filas(libro["ttf"], 2)]

    anio = lambda f, *_: str(f.year)
    mes = lambda f, *_: f"{f.year}-{f.month:02d}"
    dia = lambda f, *_: f.isoformat()

    # Perfil horario: media por hora para cada mes y para cada año.
    horas_mes = defaultdict(lambda: defaultdict(list))
    horas_anio = defaultdict(lambda: defaultdict(list))
    for f, h, p in omie:
        horas_mes[mes(f)][h].append(p)
        horas_anio[anio(f)][h].append(p)
    perfil = lambda g: {k: [media(g[k].get(h, [])) for h in range(24)] for k in sorted(g)}

    datos = {
        "actualizado": max(f for f, *_ in omie).isoformat(),
        "omie": {
            "anual": agrupar(omie, anio),
            "mensual": agrupar(omie, mes),
            "diario": agrupar(omie, dia),
            "horario_mes": perfil(horas_mes),
            "horario_anio": perfil(horas_anio),
        },
        "ssaa": {
            "anual": agrupar(ssaa, anio),
            "mensual": agrupar(ssaa, mes),
            "diario": agrupar(ssaa, dia),
        },
        "ttf": {
            "anual": agrupar(ttf, anio),
            "mensual": agrupar(ttf, mes),
            "diario": agrupar(ttf, dia),
        },
        "ultima_fecha": {
            "omie": max(f for f, *_ in omie).isoformat(),
            "ssaa": max(f for f, _ in ssaa).isoformat(),
            "ttf": max(f for f, _ in ttf).isoformat(),
        },
    }

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    contenido = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    # Se guarda como script (no .json) para que index.html funcione también abierto con doble clic.
    SALIDA.write_text(f"window.DATOS = {contenido};\n", encoding="utf-8")
    print(f"Escrito {SALIDA} ({SALIDA.stat().st_size // 1024} KB). Datos hasta {datos['actualizado']}.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
