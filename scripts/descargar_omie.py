"""Descarga de la web pública de OMIE los precios marginales del mercado diario (España)
de los días que faltan en data/omie_horario.csv y regenera la web.

Uso:
    python scripts/descargar_omie.py

Desde octubre de 2025 OMIE publica precios cuartohorarios (96 periodos); se agregan a
horas con la media de los cuatro cuartos, igual que en el Excel.
"""
import datetime as dt
import sys
import time
import urllib.error
import urllib.request

from comun import CSV_OMIE, construir_web, guardar_omie, leer_csv

URL = "https://www.omie.es/es/file-download?parents%5B0%5D=marginalpdbc&filename=marginalpdbc_{:%Y%m%d}.1"
MAX_DIAS = 60  # por si el histórico se queda muy atrás


def descargar(dia):
    """Devuelve el texto del fichero del día, o None si OMIE aún no lo ha publicado."""
    peticion = urllib.request.Request(URL.format(dia), headers={"User-Agent": "mercados-web/1.0"})
    for intento in range(3):
        try:
            with urllib.request.urlopen(peticion, timeout=30) as r:
                texto = r.read().decode("latin-1")
            return texto if "MARGINALPDBC" in texto.upper() else None
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            error = e
        except urllib.error.URLError as e:
            error = e
        time.sleep(5 * (intento + 1))
    raise RuntimeError(f"No se pudo descargar {dia}: {error}")


def a_horas(texto, dia):
    """Convierte el fichero marginalpdbc en [(dia, hora, precio_es)].

    Formato de cada línea de datos: año;mes;día;periodo;precio_PT;precio_ES;
    """
    precios = {}
    for linea in texto.splitlines():
        c = [x.strip() for x in linea.split(";")]
        if len(c) < 6 or not all(x.isdigit() for x in c[:4]):
            continue
        if dt.date(int(c[0]), int(c[1]), int(c[2])) != dia:
            continue
        precios[int(c[3])] = float(c[5].replace(",", "."))
    n = len(precios)
    if n == 0:
        return []
    if n in (23, 24, 25):
        por_hora = 1
    elif n in (92, 96, 100):
        por_hora = 4
    else:
        raise ValueError(f"{dia}: número de periodos inesperado ({n})")
    periodos = [precios[p] for p in sorted(precios)]
    horas = []
    for i in range(0, n, por_hora):
        grupo = periodos[i:i + por_hora]
        horas.append(sum(grupo) / len(grupo))
    # Igual que en el Excel: horas 0-23; el día de 23 h salta la 2 y el de 25 h repite la 2.
    if len(horas) == 23:
        etiquetas = [h for h in range(24) if h != 2]
    elif len(horas) == 25:
        etiquetas = [0, 1, 2, 2] + list(range(3, 24))
    else:
        etiquetas = list(range(24))
    return [(dia, h, p) for h, p in zip(etiquetas, horas)]


def main():
    filas = leer_csv(CSV_OMIE)
    ultimo = max(f for f, _, _ in filas)
    # El mercado diario de mañana se publica hacia las 13:00 (hora peninsular).
    manana = dt.date.today() + dt.timedelta(days=1)
    nuevos = []
    dia = ultimo + dt.timedelta(days=1)
    while dia <= manana and len(nuevos) < MAX_DIAS * 25:
        texto = descargar(dia)
        if texto is None:
            print(f"{dia}: todavía no publicado")
            break
        horas = a_horas(texto, dia)
        if not horas:
            print(f"{dia}: fichero sin datos")
            break
        nuevos += horas
        print(f"{dia}: {len(horas)} horas, media {sum(p for *_, p in horas) / len(horas):.2f} €/MWh")
        dia += dt.timedelta(days=1)

    if not nuevos:
        print("Sin días nuevos.")
        return 0
    guardar_omie(filas + nuevos)
    construir_web()
    return 0


if __name__ == "__main__":
    sys.exit(main())
