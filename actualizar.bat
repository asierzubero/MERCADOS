@echo off
chcp 65001 >nul
rem Regenera data\datos.js a partir del Excel. Cambia la ruta si el Excel se mueve.
set "EXCEL=C:\Users\azl01i\OneDrive - Sidenor\DPTO_MAE - General\3. ENERGÍA\EE Y GN FACTURACION\OMIE mercados energeticos.xlsx"
python "%~dp0scripts\actualizar_datos.py" "%EXCEL%"
pause
