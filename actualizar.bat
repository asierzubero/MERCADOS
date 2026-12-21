@echo off
chcp 65001 >nul
rem Importa el Excel a data\ y regenera la web. Cambia la ruta si el Excel se mueve.
set "EXCEL=C:\Users\azl01i\OneDrive - Sidenor\DPTO_MAE - General\3. ENERGÍA\EE Y GN FACTURACION\OMIE mercados energeticos.xlsx"
python "%~dp0scripts\importar_excel.py" "%EXCEL%"
pause
