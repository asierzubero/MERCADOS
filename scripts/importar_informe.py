"""Importa SSAA diario y TTF day-ahead del «Informe Precios Gas y Electricidad DD_MM_AAAA.xlsx»
y regenera la web.

Uso:
    python scripts/importar_informe.py "ruta/a/la/carpeta o al fichero .xlsx"

Si se pasa una carpeta, usa el informe con la fecha más reciente en el nombre.
Hojas que lee: SSAA_Diario (Fecha, SSAA €/MWh) y TTF_DA_OMIE (Fecha, TTF_DAY AHEAD, OMIE).
Solo se toman días hasta la fecha del informe: los posteriores suelen estar incompletos.
Solo lee el Excel; nunca lo modifica. El OMIE horario no se toca (viene de omie.es).
"""
import datetime as dt
import re
import sys
from pathlib import Path

import openpyxl

from comun import CSV_SSAA, CSV_TTF, construir_web, escribir_csv, leer_csv

PATRON = re.compile(r"Informe Precios Gas y Electricidad (\d{1,2})_(\d{1,2})_(\d{4})\.xlsx$", re.I)


def fecha_informe(ruta):
    m = PATRON.search(ruta.name)
    return dt.date(int(m[3]), int(m[2]), int(m[1])) if m else None


def elegir_fichero(ruta):
    ruta = Path(ruta)
    if ruta.is_file():
        return ruta
    informes = [p for p in ruta.glob("*.xlsx") if fecha_informe(p) and not p.name.startswith("~$")]
    if not informes:
        sys.exit(f"No hay ningún «Informe Precios Gas y Electricidad DD_MM_AAAA.xlsx» en {ruta}")
    return max(informes, key=fecha_informe)


def leer_hoja(libro, hoja, hasta):
    filas = []
    for fila in libro[hoja].iter_rows(min_row=4, max_col=2, values_only=True):
        fecha, valor = fila
        if isinstance(fecha, dt.datetime) and isinstance(valor, (int, float)) and fecha.date() <= hasta:
            filas.append((fecha.date(), float(valor)))
    return filas


def fusionar(ruta_csv, nuevos):
    actuales = {f: v for f, v in leer_csv(ruta_csv)}
    # El informe redondea a 2 decimales: sólo se sustituye si el valor cambia de verdad
    # (p. ej. SSAA provisional que REE revisa después).
    cambiados = {f: v for f, v in nuevos if actuales.get(f) is None or abs(actuales[f] - v) > 0.0051}
    cambios = len(cambiados)
    actuales.update(cambiados)
    escribir_csv(ruta_csv, ["fecha", "precio"], list(actuales.items()))
    return cambios


def main(ruta):
    fichero = elegir_fichero(ruta)
    hasta = fecha_informe(fichero) or dt.date.today()
    libro = openpyxl.load_workbook(fichero, read_only=True, data_only=True)
    ssaa = leer_hoja(libro, "SSAA_Diario", hasta)
    ttf = leer_hoja(libro, "TTF_DA_OMIE", hasta)
    print(f"{fichero.name}: SSAA hasta {ssaa[-1][0]}, TTF hasta {ttf[-1][0]}")
    print(f"Días nuevos o cambiados: SSAA {fusionar(CSV_SSAA, ssaa)}, TTF {fusionar(CSV_TTF, ttf)}")
    construir_web()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
