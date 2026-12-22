"""Añade al Excel original («OMIE mercados energeticos.xlsx») los días que le faltan, a partir de
los CSV de data/ (OMIE horario, SSAA y TTF diarios).

Uso:
    python scripts/actualizar_excel_original.py ENTRADA.xlsx SALIDA.xlsx

El libro tiene modelo de datos, conexiones, tablas y comentarios que openpyxl destruiría, así que se
edita el XML directamente: solo se añaden filas al final de las hojas omie, ssaa y ttf (con el mismo
formato que las últimas filas) y se amplían las tablas. No se cambia ningún valor existente.
Tras abrirlo, Excel puede pedir «Actualizar todo» para refrescar el modelo de datos.
"""
import datetime as dt
import re
import sys
import zipfile
from html import unescape

from comun import CSV_OMIE, CSV_SSAA, CSV_TTF, leer_csv

ORIGEN_EXCEL = dt.date(1899, 12, 30)
HOJAS = {"omie": "xl/worksheets/sheet1.xml", "ssaa": "xl/worksheets/sheet2.xml", "ttf": "xl/worksheets/sheet3.xml"}
TABLAS = {"omie": "xl/tables/table1.xml", "ssaa": "xl/tables/table2.xml", "ttf": "xl/tables/table3.xml"}


def cadenas_compartidas(z):
    xml = z.read("xl/sharedStrings.xml").decode("utf-8")
    return [unescape(re.sub(r"<[^>]+>", "", si)) for si in re.findall(r"<si>(.*?)</si>", xml, re.S)]


def ultima_fila(xml):
    filas = re.findall(r'<row r="(\d+)"[^>]*>(.*?)</row>', xml[-20000:], re.S)
    return int(filas[-1][0]), filas[-1][1]


def valor_celda(fila_xml, col, cadenas):
    m = re.search(rf'<c r="{col}\d+"([^>]*)>(.*?)</c>', fila_xml, re.S)
    if not m:
        return None, None
    attrs, cuerpo = m.groups()
    estilo = re.search(r's="(\d+)"', attrs)
    estilo = estilo.group(1) if estilo else None
    if 't="s"' in attrs:
        return cadenas[int(re.search(r"<v>(\d+)</v>", cuerpo).group(1))], estilo
    if 't="inlineStr"' in attrs:
        return unescape(re.sub(r"<[^>]+>", "", cuerpo)), estilo
    v = re.search(r"<v>([^<]+)</v>", cuerpo)
    return (v.group(1) if v else None), estilo


def a_fecha(valor):
    if "/" in valor:
        d, m, a = (int(x) for x in valor.split("/"))
        return dt.date(a, m, d)
    return ORIGEN_EXCEL + dt.timedelta(days=int(float(valor)))


def celda(ref, estilo, contenido):
    s = f' s="{estilo}"' if estilo else ""
    return f'<c r="{ref}"{s}{contenido}</c>'


def ampliar_tabla(xml, ultima):
    return re.sub(r'ref="A1:([A-Z]+)\d+"', lambda m: f'ref="A1:{m.group(1)}{ultima}"', xml)


def main(entrada, salida):
    zin = zipfile.ZipFile(entrada)
    cadenas = cadenas_compartidas(zin)
    nuevos_xml, resumen = {}, []

    for hoja, ruta in HOJAS.items():
        xml = zin.read(ruta).decode("utf-8")
        n, ult = ultima_fila(xml)
        fecha_txt, est_a = valor_celda(ult, "A", cadenas)
        ultimo_dia = a_fecha(fecha_txt)
        _, est_b = valor_celda(ult, "B", cadenas)
        _, est_c = valor_celda(ult, "C", cadenas)
        spans = re.search(r'<row r="\d+"( spans="[^"]+")?', re.findall(r'<row r="\d+"[^>]*>', xml[-3000:])[-1]).group(1) or ""

        filas = []
        if hoja == "omie":
            for f, h, p in leer_csv(CSV_OMIE):
                if f > ultimo_dia:
                    n += 1
                    texto = f"{f.day}/{f.month}/{f.year}"  # igual que el resto de la columna
                    filas.append(f'<row r="{n}"{spans} x14ac:dyDescent="0.25">'
                                 + celda(f"A{n}", est_a, f' t="inlineStr"><is><t>{texto}</t></is>')
                                 + celda(f"B{n}", est_b, f"><v>{h}</v>")
                                 + celda(f"C{n}", est_c, f"><v>{round(p, 4)}</v>") + "</row>")
        else:
            serie = leer_csv(CSV_SSAA if hoja == "ssaa" else CSV_TTF)
            for f, p in serie:
                if f > ultimo_dia:
                    n += 1
                    filas.append(f'<row r="{n}"{spans} x14ac:dyDescent="0.25">'
                                 + celda(f"A{n}", est_a, f"><v>{(f - ORIGEN_EXCEL).days}</v>")
                                 + celda(f"B{n}", est_b, f"><v>{round(p, 4)}</v>") + "</row>")
        if not filas:
            resumen.append(f"{hoja}: al día (hasta {ultimo_dia})")
            continue
        xml = xml.replace("</sheetData>", "".join(filas) + "</sheetData>", 1)
        xml = re.sub(r'<dimension ref="A1:([A-Z]+)\d+"/>', lambda m: f'<dimension ref="A1:{m.group(1)}{n}"/>', xml, count=1)
        nuevos_xml[ruta] = xml
        nuevos_xml[TABLAS[hoja]] = ampliar_tabla(zin.read(TABLAS[hoja]).decode("utf-8"), n)
        resumen.append(f"{hoja}: +{len(filas)} filas (de {ultimo_dia + dt.timedelta(days=1)} en adelante, última fila {n})")

    with zipfile.ZipFile(salida, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            datos = nuevos_xml[info.filename].encode("utf-8") if info.filename in nuevos_xml else zin.read(info.filename)
            zout.writestr(info, datos, compress_type=zipfile.ZIP_DEFLATED)
    print("\n".join(resumen))
    return 0 if nuevos_xml else 2  # 2 = sin cambios


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1], sys.argv[2]))
