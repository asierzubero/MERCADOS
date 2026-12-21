"""Funciones compartidas: lectura/escritura de los CSV de datos y generación de data/datos.js."""
import csv
import datetime as dt
import json
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DATA = RAIZ / "data"
CSV_OMIE = DATA / "omie_horario.csv"  # fecha,hora,precio  (hora 0-23; 23 o 25 filas en cambio de hora)
CSV_SSAA = DATA / "ssaa_diario.csv"   # fecha,precio
CSV_TTF = DATA / "ttf_diario.csv"     # fecha,precio
SALIDA_JS = DATA / "datos.js"
SALIDA_HORAS = DATA / "omie_horas.js"  # precios hora a hora de cada día del mes en curso


def leer_csv(ruta):
    with open(ruta, newline="", encoding="utf-8") as f:
        filas = list(csv.reader(f))[1:]
    if ruta == CSV_OMIE:
        return [(dt.date.fromisoformat(a), int(h), float(p)) for a, h, p in filas]
    return [(dt.date.fromisoformat(a), float(p)) for a, p in filas]


def escribir_csv(ruta, cabecera, filas):
    filas = sorted(filas, key=lambda r: r[:-1])
    with open(ruta, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(cabecera)
        for r in filas:
            w.writerow([r[0].isoformat(), *r[1:-1], round(r[-1], 4)])


def guardar_omie(filas):
    escribir_csv(CSV_OMIE, ["fecha", "hora", "precio"], filas)


def media(lista):
    return round(sum(lista) / len(lista), 3) if lista else None


def agrupar(registros, clave):
    grupos = defaultdict(list)
    for r in registros:
        grupos[clave(r[0])].append(r[-1])
    return {k: media(v) for k, v in sorted(grupos.items())}


def construir_web():
    """Lee los CSV y escribe data/datos.js con todos los agregados que usa la web."""
    omie, ssaa, ttf = leer_csv(CSV_OMIE), leer_csv(CSV_SSAA), leer_csv(CSV_TTF)
    anio = lambda f: str(f.year)
    mes = lambda f: f"{f.year}-{f.month:02d}"
    dia = lambda f: f.isoformat()

    horas_mes = defaultdict(lambda: defaultdict(list))
    horas_anio = defaultdict(lambda: defaultdict(list))
    for f, h, p in omie:
        horas_mes[mes(f)][h].append(p)
        horas_anio[anio(f)][h].append(p)
    perfil = lambda g: {k: [media(g[k].get(h, [])) for h in range(24)] for k in sorted(g)}

    serie = lambda regs: {"anual": agrupar(regs, anio), "mensual": agrupar(regs, mes), "diario": agrupar(regs, dia)}
    ultima = lambda regs: max(r[0] for r in regs).isoformat()
    datos = {
        "actualizado": ultima(omie),
        "omie": {**serie(omie), "horario_mes": perfil(horas_mes), "horario_anio": perfil(horas_anio)},
        "ssaa": serie(ssaa),
        "ttf": serie(ttf),
        "ultima_fecha": {"omie": ultima(omie), "ssaa": ultima(ssaa), "ttf": ultima(ttf)},
    }
    contenido = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    # Se guarda como script (no .json) para que index.html funcione también abierto con doble clic.
    SALIDA_JS.write_text(f"window.DATOS = {contenido};\n", encoding="utf-8")
    # Solo el mes en curso (el último con datos): es lo único que se puede elegir en la web.
    ultimo = max(f for f, _, _ in omie)
    por_dia = defaultdict(list)
    for f, h, p in omie:
        if (f.year, f.month) == (ultimo.year, ultimo.month):
            por_dia[f.isoformat()].append(round(p, 2))
    horas = json.dumps(dict(sorted(por_dia.items())), separators=(",", ":"))
    SALIDA_HORAS.write_text(f"window.OMIE_HORAS = {horas};\n", encoding="utf-8")

    print(f"Escrito {SALIDA_JS.name} ({SALIDA_JS.stat().st_size // 1024} KB). OMIE hasta {datos['actualizado']}, "
          f"SSAA hasta {datos['ultima_fecha']['ssaa']}, TTF hasta {datos['ultima_fecha']['ttf']}.")
