"""Importa el Excel de mercados (hojas omie, ssaa, ttf) a los CSV de data/ y regenera la web.

Uso:
    python scripts/importar_excel.py "ruta/OMIE mercados energeticos.xlsx"

Solo lee el Excel; nunca lo modifica. SSAA y TTF se sustituyen por lo que tenga el Excel.
En OMIE manda el Excel para los días que contiene; se conservan los días posteriores
que ya se hubieran descargado automáticamente de OMIE.
"""
import datetime as dt
import sys

import openpyxl

from comun import CSV_OMIE, CSV_SSAA, CSV_TTF, construir_web, escribir_csv, guardar_omie, leer_csv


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


def filas(hoja, columnas):
    for fila in hoja.iter_rows(min_row=2, max_col=columnas, values_only=True):
        if fila[0] is not None and fila[-1] is not None:
            yield fila


def main(ruta_excel):
    libro = openpyxl.load_workbook(ruta_excel, read_only=True, data_only=True)
    omie = [(a_fecha(f), int(h), float(p)) for f, h, p in filas(libro["omie"], 3)]
    ssaa = [(a_fecha(f), float(v)) for f, v in filas(libro["ssaa"], 2)]
    ttf = [(a_fecha(f), float(v)) for f, v in filas(libro["ttf"], 2)]

    dias_excel = {f for f, _, _ in omie}
    previos = leer_csv(CSV_OMIE) if CSV_OMIE.exists() else []
    omie += [r for r in previos if r[0] not in dias_excel]

    guardar_omie(omie)
    escribir_csv(CSV_SSAA, ["fecha", "precio"], ssaa)
    escribir_csv(CSV_TTF, ["fecha", "precio"], ttf)
    construir_web()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
