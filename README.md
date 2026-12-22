# Informe mercados energéticos

Web estática con los precios de electricidad (OMIE + SSAA) y gas (TTF), generada a partir del Excel
`OMIE mercados energeticos.xlsx`. Replica los informes de Power BI con filtros de año y mes.

- `index.html`, `styles.css`, `app.js`: la web. Se abre con doble clic o se publica en GitHub Pages.
- `data/omie_horario.csv`, `data/ssaa_diario.csv`, `data/ttf_diario.csv`: datos base.
- `data/datos.js`: datos ya agregados que lee la web (se genera, no editar a mano).
- `scripts/descargar_omie.py`: descarga de omie.es los precios del mercado diario que falten.
- `scripts/importar_informe.py`: importa SSAA y TTF del informe diario de la carpeta «z mercados».
- `scripts/actualizar_excel_original.py`: añade al Excel original los días nuevos de OMIE, SSAA y TTF
  (edita el XML para no romper su modelo de datos; no cambia valores existentes).
- `scripts/importar_excel.py`: lee el Excel (sin modificarlo) y actualiza los CSV y la web.
- `.github/workflows/actualizar-omie.yml`: ejecuta la descarga de OMIE cada día en GitHub.
- `vendor/`: Chart.js y su plugin de etiquetas, incluidos para que funcione sin internet.

## Actualización

- **OMIE horario: automática.** Cada día, hacia las 14:30 (hora de Madrid), GitHub descarga de
  omie.es el precio del día siguiente (los cuartos de hora se promedian a horas) y lo sube al
  repositorio. Se puede lanzar a mano en Actions › «Actualizar OMIE diario» › Run workflow.
- **SSAA y TTF day-ahead: desde el informe diario.** `python scripts/importar_informe.py "carpeta z mercados"`
  toma el «Informe Precios Gas y Electricidad DD_MM_AAAA.xlsx» más reciente (hojas SSAA_Diario y
  TTF_DA_OMIE) y actualiza los CSV y la web. De la hoja Resumen genera `data/europa.js`
  (pestaña «Europa · futuros»: precios definitivos, mes en curso y futuros por mercado). Las revisiones de SSAA del informe sustituyen a las antiguas.
- **Excel histórico (opcional).** Añade las filas al Excel como siempre, ejecuta `actualizar.bat`
  (o `python scripts/importar_excel.py "ruta\al\Excel.xlsx"`, requiere `pip install openpyxl`)
  y sube los cambios de `data/`. En OMIE manda el Excel para los días que contiene.

## Formato esperado del Excel

| Hoja | Columnas |
|------|----------|
| omie | FECHA (d/m/aaaa o fecha), HORA (0-23), PRECIO €/MWh |
| ssaa | Fecha, SSAA €/MWh (diario) |
| ttf  | FECHA, PRECIO €/MWh (diario) |
