"""Importa SSAA diario y TTF day-ahead del «Informe Precios Gas y Electricidad DD_MM_AAAA.xlsx»
y regenera la web.

Uso:
    python scripts/importar_informe.py "ruta/a/la/carpeta o al fichero .xlsx"

Si se pasa una carpeta, usa el informe con la fecha más reciente en el nombre.
Hojas que lee: SSAA_Diario (Fecha, SSAA €/MWh) y TTF_DA_OMIE (Fecha, TTF_DAY AHEAD, OMIE).
Solo se toman días hasta la fecha del informe: los posteriores suelen estar incompletos.
Además lee la hoja Resumen (precios europeos de electricidad y gas, reales y futuros) y
escribe data/europa.js para la pestaña «Europa».
Solo lee el Excel; nunca lo modifica. El OMIE horario no se toca (viene de omie.es).
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

import openpyxl

from comun import CSV_SSAA, CSV_TTF, DATA, construir_web, escribir_csv, leer_csv

SALIDA_EUROPA = DATA / "europa.js"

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


def leer_resumen(libro, fecha):
    """Hoja Resumen: filas con nombre en la columna B y valores desde la C.

    Columnas C..Z = enero del año del informe + 23 meses; AA y AB = futuros anuales (año+1, año+2).
    Meses anteriores al del informe: precio definitivo; mes del informe: real del mes en curso
    (parcial); meses posteriores y anuales: futuros. Los 0 se tratan como «sin dato».
    """
    hoja = libro["Resumen"]
    filas = [list(f) for f in hoja.iter_rows(min_row=1, max_row=hoja.max_row, max_col=28, values_only=True)]
    meses = []
    a, m = fecha.year, 1
    for _ in range(24):
        meses.append(f"{a}-{m:02d}")
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    anuales = [f"YR-{(fecha.year + 1) % 100:02d}", f"YR-{(fecha.year + 2) % 100:02d}"]

    bloques, actual = {"electricidad": {}, "gas": {}}, None
    for fila in filas:
        nombre = fila[1] if len(fila) > 1 else None
        if not isinstance(nombre, str):
            continue
        clave = nombre.strip().upper()
        if clave == "ELECTRICIDAD":
            actual = "electricidad"
            continue
        if clave == "GAS":
            actual = "gas"
            continue
        valores = fila[2:28]
        if actual is None or not any(isinstance(v, (int, float)) for v in valores):
            continue
        limpio = [round(float(v), 3) if isinstance(v, (int, float)) and v != 0 else None for v in valores]
        limpio += [None] * (26 - len(limpio))
        bloques[actual][nombre.strip()] = {"mensual": limpio[:24], "anual": limpio[24:26]}

    return {
        "fecha_informe": fecha.isoformat(),
        "mes_en_curso": f"{fecha.year}-{fecha.month:02d}",
        "meses": meses,
        "anuales": anuales,
        **bloques,
    }


def main(ruta):
    fichero = elegir_fichero(ruta)
    hasta = fecha_informe(fichero) or dt.date.today()
    libro = openpyxl.load_workbook(fichero, read_only=True, data_only=True)
    ssaa = leer_hoja(libro, "SSAA_Diario", hasta)
    ttf = leer_hoja(libro, "TTF_DA_OMIE", hasta)
    print(f"{fichero.name}: SSAA hasta {ssaa[-1][0]}, TTF hasta {ttf[-1][0]}")
    print(f"Días nuevos o cambiados: SSAA {fusionar(CSV_SSAA, ssaa)}, TTF {fusionar(CSV_TTF, ttf)}")
    if "Resumen" in libro.sheetnames:
        europa = leer_resumen(libro, hasta)
        contenido = json.dumps(europa, ensure_ascii=False, separators=(",", ":"))
        SALIDA_EUROPA.write_text(f"window.EUROPA = {contenido};\n", encoding="utf-8")
        print(f"Escrito {SALIDA_EUROPA.name}: {len(europa['electricidad'])} mercados eléctricos, "
              f"{len(europa['gas'])} de gas (informe del {hasta}).")
    construir_web()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
