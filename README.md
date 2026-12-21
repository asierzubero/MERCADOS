# Informe mercados energéticos

Web estática con los precios de electricidad (OMIE + SSAA) y gas (TTF), generada a partir del Excel
`OMIE mercados energeticos.xlsx`. Replica los informes de Power BI con filtros de año y mes.

- `index.html`, `styles.css`, `app.js`: la web. Se abre con doble clic o se publica en GitHub Pages.
- `data/datos.js`: datos ya agregados (medias anuales, mensuales, diarias y perfil horario).
- `scripts/actualizar_datos.py`: lee el Excel (sin modificarlo) y regenera `data/datos.js`.
- `vendor/`: Chart.js y su plugin de etiquetas, incluidos para que funcione sin internet.

## Actualizar los datos

1. Añade las filas nuevas al Excel como siempre (hojas `omie`, `ssaa`, `ttf`).
2. Ejecuta `actualizar.bat` (Windows) o:

   ```
   pip install openpyxl
   python scripts/actualizar_datos.py "C:\ruta\OMIE mercados energeticos.xlsx"
   ```
3. Sube el `data/datos.js` nuevo al repositorio (commit + push).

## Formato esperado del Excel

| Hoja | Columnas |
|------|----------|
| omie | FECHA (d/m/aaaa o fecha), HORA (0-23), PRECIO €/MWh |
| ssaa | Fecha, SSAA €/MWh (diario) |
| ttf  | FECHA, PRECIO €/MWh (diario) |
