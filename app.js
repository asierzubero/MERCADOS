/* Informe mercados energéticos: OMIE (electricidad) y TTF (gas).
   Los datos vienen de data/datos.js, generado por scripts/actualizar_datos.py. */
(() => {
  const D = window.DATOS;
  Chart.register(ChartDataLabels);
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = "#5c6370";
  Chart.defaults.plugins.legend.display = false;
  Chart.defaults.plugins.datalabels.display = false;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = 300;

  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];
  const ROJO = "#d94452";
  const AZUL = "#2f80ed";

  const n1 = (v) => v == null ? "–" : v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n0 = (v) => v == null ? "–" : v.toLocaleString("es-ES", { maximumFractionDigits: 0 });
  const fechaLarga = (iso) => {
    const [a, m, d] = iso.split("-").map(Number);
    return `${d} de ${MESES_LARGO[m - 1]} de ${a}`;
  };

  // Escala verde → amarillo → naranja → rojo según el valor (como en Power BI).
  const PARADAS = [[166, 227, 161], [233, 221, 143], [232, 160, 122], [217, 68, 82]];
  function colorValor(v, min, max) {
    const t = max > min ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0.5;
    const pos = t * (PARADAS.length - 1);
    const i = Math.min(PARADAS.length - 2, Math.floor(pos));
    const f = pos - i;
    const c = PARADAS[i].map((x, k) => Math.round(x + (PARADAS[i + 1][k] - x) * f));
    return `rgb(${c.join(",")})`;
  }
  const coloresEscala = (vals) => {
    const v = vals.filter((x) => x != null);
    const min = Math.min(...v), max = Math.max(...v);
    return vals.map((x) => (x == null ? "transparent" : colorValor(x, min, max)));
  };

  // ---------- Estado y filtros ----------
  const aniosDe = (serie) => Object.keys(D[serie].anual);
  const estado = { pestana: "omie", anio: null, mes: null, dia: null }; // dia: "AAAA-MM-DD" para el horario de un día // mes: "01".."12" o "todos"

  const ultimoMes = (serie, anio) => {
    const ms = Object.keys(D[serie].mensual).filter((k) => k.startsWith(anio + "-"));
    return ms.length ? ms[ms.length - 1].slice(5) : "todos";
  };

  function asegurarFiltros() {
    const anios = aniosDe(estado.pestana);
    if (!anios.includes(estado.anio)) {
      estado.anio = anios[anios.length - 1];
      estado.mes = ultimoMes(estado.pestana, estado.anio);
    }
    if (estado.mes !== "todos" && D[estado.pestana].mensual[`${estado.anio}-${estado.mes}`] == null) {
      estado.mes = ultimoMes(estado.pestana, estado.anio);
    }
  }

  function pintarFiltros() {
    const cajaA = document.getElementById("filtro-anio");
    cajaA.replaceChildren(...aniosDe(estado.pestana).slice().reverse().map((a) => {
      const b = document.createElement("button");
      b.textContent = a;
      b.setAttribute("aria-pressed", String(a === estado.anio));
      b.addEventListener("click", () => elegirAnio(a));
      return b;
    }));
    const cajaM = document.getElementById("filtro-mes");
    const opciones = ["todos", ...MESES.map((_, i) => String(i + 1).padStart(2, "0"))];
    cajaM.replaceChildren(...opciones.map((m) => {
      const b = document.createElement("button");
      b.textContent = m === "todos" ? "Todo el año" : MESES[Number(m) - 1];
      b.setAttribute("aria-pressed", String(m === estado.mes));
      b.disabled = m !== "todos" && D[estado.pestana].mensual[`${estado.anio}-${m}`] == null;
      b.addEventListener("click", () => elegirMes(m));
      return b;
    }));
  }

  function elegirAnio(a) {
    if (a === estado.anio) return;
    estado.anio = a;
    estado.dia = null;
    if (estado.mes !== "todos" && D[estado.pestana].mensual[`${a}-${estado.mes}`] == null) {
      estado.mes = ultimoMes(estado.pestana, a);
    }
    actualizar();
  }
  function elegirMes(m) {
    estado.mes = estado.mes === m && m !== "todos" ? "todos" : m;
    estado.dia = null;
    actualizar();
  }

  // ---------- Utilidades de gráficos ----------
  const graficos = {};
  function grafico(id, config) {
    if (graficos[id]) {
      graficos[id].data = config.data;
      graficos[id].options = config.options;
      graficos[id].update();
    } else {
      graficos[id] = new Chart(document.getElementById(id), config);
    }
  }

  const ejeY = (extra = {}) => ({
    grid: { color: "#eef0f3" }, border: { display: false },
    ticks: { callback: (v) => (Number.isInteger(v) ? n0(v) : n1(v)) }, ...extra,
  });
  const ejeX = (extra = {}) => ({ grid: { display: false }, border: { color: "#d5d9e0" }, ...extra });
  const tooltipEuros = (prefijo = "") => ({
    callbacks: { label: (c) => `${prefijo || c.dataset.label}: ${n1(c.parsed.y)} €/MWh` },
  });

  function barrasColor(id, etiquetas, valores, { onClick, resaltar, titulo, etiquetaX } = {}) {
    const colores = coloresEscala(valores);
    grafico(id, {
      type: "bar",
      data: {
        labels: etiquetas,
        datasets: [{
          label: titulo || "Media", data: valores, backgroundColor: colores,
          borderRadius: 4, borderSkipped: "start", maxBarThickness: 56,
          borderWidth: etiquetas.map((_, i) => (i === resaltar ? 2 : 0)), borderColor: "#1f2328",
        }],
      },
      options: {
        layout: { padding: { top: 18 } },
        scales: { x: ejeX({ title: { display: !!etiquetaX, text: etiquetaX } }), y: ejeY({ beginAtZero: true }) },
        plugins: {
          tooltip: tooltipEuros(titulo || "Media"),
          datalabels: {
            display: (c) => c.dataset.data[c.dataIndex] != null,
            anchor: "end", align: "end", offset: 2, color: "#1f2328", font: { size: 11 },
            formatter: (v) => n1(v),
          },
        },
        onClick: onClick ? (_, els) => els.length && onClick(els[0].index) : undefined,
        onHover: onClick ? (e, els) => { e.native.target.style.cursor = els.length ? "pointer" : "default"; } : undefined,
      },
    });
  }

  // Etiqueta sólo extremos locales (y primero/último) para no saturar la línea.
  function indicesExtremos(v, maxEtiquetas) {
    const idx = new Set([0, v.length - 1]);
    if (v.length <= maxEtiquetas) {
      for (let i = 1; i < v.length - 1; i++) {
        if ((v[i] > v[i - 1] && v[i] >= v[i + 1]) || (v[i] < v[i - 1] && v[i] <= v[i + 1])) idx.add(i);
      }
    } else {
      idx.add(v.indexOf(Math.max(...v)));
      idx.add(v.indexOf(Math.min(...v)));
    }
    return idx;
  }

  function areaDiaria(id, serie, color, relleno) {
    const prefijo = estado.mes === "todos" ? `${estado.anio}-` : `${estado.anio}-${estado.mes}-`;
    const dias = Object.keys(D[serie].diario).filter((k) => k.startsWith(prefijo));
    const valores = dias.map((k) => D[serie].diario[k]);
    const etiquetas = dias.map((k) => {
      const [, m, d] = k.split("-");
      return `${d} ${MESES[Number(m) - 1]}`;
    });
    const marcar = indicesExtremos(valores, 40);
    const min = Math.min(...valores), max = Math.max(...valores);
    const margen = Math.max(2, (max - min) * 0.12);
    grafico(id, {
      type: "line",
      data: {
        labels: etiquetas,
        datasets: [{
          label: "Media diaria", data: valores, borderColor: color, backgroundColor: relleno,
          fill: "start", borderWidth: 2, tension: 0.15, pointRadius: 0, pointHoverRadius: 5,
          pointHitRadius: 12,
        }],
      },
      options: {
        layout: { padding: { top: 16, right: 12, left: 6 } },
        interaction: { mode: "index", intersect: false },
        scales: {
          x: ejeX({ ticks: { maxTicksLimit: 10, autoSkip: true, maxRotation: 0 } }),
          y: ejeY({ suggestedMin: Math.max(0, min - margen), suggestedMax: max + margen }),
        },
        plugins: {
          tooltip: tooltipEuros("Media diaria"),
          datalabels: {
            display: (c) => marcar.has(c.dataIndex),
            align: (c) => {
              const i = c.dataIndex, v = valores;
              if (i === 0) return -45; // arriba a la derecha, lejos del eje
              if (i === v.length - 1) return v[i] < v[i - 1] ? 135 : -135;
              return v[i] < v[i - 1] ? "bottom" : "top";
            },
            offset: 4, color: "#1f2328", font: { size: 11 }, formatter: (v) => n0(v),
            clamp: true, clip: false,
          },
        },
      },
    });
  }

  function kpis(id, tarjetas) {
    document.getElementById(id).replaceChildren(...tarjetas.map(([titulo, valor, nota]) => {
      const div = document.createElement("div");
      div.className = "kpi";
      const t = document.createElement("div"); t.className = "k-titulo"; t.textContent = titulo;
      const v = document.createElement("div"); v.className = "k-valor"; v.textContent = n1(valor) + " ";
      const u = document.createElement("small"); u.textContent = "€/MWh"; v.append(u);
      div.append(t, v);
      if (nota) { const s = document.createElement("div"); s.className = "k-nota"; s.textContent = nota; div.append(s); }
      return div;
    }));
  }

  const textoPeriodo = () => (estado.mes === "todos" ? estado.anio : `${MESES_LARGO[Number(estado.mes) - 1]} ${estado.anio}`);
  const mesesDelAnio = (serie) => MESES.map((_, i) => D[serie].mensual[`${estado.anio}-${String(i + 1).padStart(2, "0")}`] ?? null);
  // Media del periodo filtrado: anual si "Todo el año", mensual si hay un mes elegido.
  const mediaPeriodo = (serie) => (estado.mes === "todos"
    ? D[serie].anual[estado.anio]
    : D[serie].mensual[`${estado.anio}-${estado.mes}`]) ?? null;
  const ultimoDiaPeriodo = (serie) => {
    const prefijo = estado.mes === "todos" ? `${estado.anio}-` : `${estado.anio}-${estado.mes}-`;
    const dias = Object.keys(D[serie].diario).filter((k) => k.startsWith(prefijo));
    return dias[dias.length - 1];
  };
  const mesIndice = () => (estado.mes === "todos" ? undefined : Number(estado.mes) - 1);

  // ---------- OMIE ----------
  function pintarOmie() {
    const anios = aniosDe("omie");
    const omie = anios.map((a) => D.omie.anual[a]);
    const ssaa = anios.map((a) => D.ssaa.anual[a] ?? null);
    const total = omie.map((v, i) => v + (ssaa[i] ?? 0));
    const sel = anios.indexOf(estado.anio);
    grafico("g-omie-anual", {
      type: "bar",
      data: {
        labels: anios,
        datasets: [
          {
            label: "OMIE", data: omie, stack: "s",
            backgroundColor: anios.map((_, i) => (i === sel ? ROJO : "rgba(217,68,82,.55)")),
            borderRadius: { bottomLeft: 4, bottomRight: 4 }, borderSkipped: false, maxBarThickness: 48,
          },
          {
            label: "SSAA", data: ssaa, stack: "s", backgroundColor: "#ffffff",
            borderColor: anios.map((_, i) => (i === sel ? ROJO : "rgba(217,68,82,.55)")),
            borderWidth: 1.5, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: false, maxBarThickness: 48,
          },
        ],
      },
      options: {
        layout: { padding: { top: 20 } },
        scales: { x: ejeX({ stacked: true }), y: ejeY({ stacked: true, beginAtZero: true }) },
        interaction: { mode: "index", intersect: false },
        plugins: {
          tooltip: {
            callbacks: {
              label: (c) => `${c.dataset.label}: ${n1(c.parsed.y)} €/MWh`,
              footer: (items) => `OMIE + SSAA: ${n1(total[items[0].dataIndex])} €/MWh`,
            },
          },
          datalabels: {
            display: (c) => c.datasetIndex === 0 || (ssaa[c.dataIndex] ?? 0) >= 8,
            color: (c) => (c.datasetIndex === 0 ? "#fff" : "#1f2328"),
            font: (c) => ({ size: 11, weight: c.datasetIndex === 0 ? "600" : "400" }),
            formatter: (v) => n1(v),
          },
        },
        onClick: (_, els) => els.length && elegirAnio(anios[els[0].index]),
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? "pointer" : "default"; },
      },
      plugins: [{
        // Total OMIE + SSAA encima de cada barra.
        id: "totales",
        afterDatasetsDraw(chart) {
          const { ctx } = chart;
          const meta = chart.getDatasetMeta(ssaa.some((v) => v != null) ? 1 : 0);
          ctx.save();
          ctx.font = `11px ${Chart.defaults.font.family}`;
          ctx.fillStyle = "#8a919c";
          ctx.textAlign = "center";
          chart.getDatasetMeta(0).data.forEach((bar, i) => {
            const top = ssaa[i] != null ? meta.data[i].y : bar.y;
            ctx.fillText(n1(total[i]), bar.x, top - 5);
          });
          ctx.restore();
        },
      }],
    });

    document.getElementById("t-omie-diario").textContent = textoPeriodo();
    areaDiaria("g-omie-diario", "omie", AZUL, "rgba(47,128,237,.35)");

    document.getElementById("t-omie-mensual").textContent = estado.anio;
    barrasColor("g-omie-mensual", MESES, mesesDelAnio("omie"), {
      titulo: "OMIE", resaltar: mesIndice(),
      onClick: (i) => elegirMes(String(i + 1).padStart(2, "0")),
    });

    pintarHorario();

    const om = mediaPeriodo("omie"), ss = mediaPeriodo("ssaa");
    const ultOmie = ultimoDiaPeriodo("omie");
    kpis("kpis-omie", [
      [`OMIE media ${textoPeriodo()}`, om],
      [`SSAA media ${textoPeriodo()}`, ss, ss == null ? "Sin datos de SSAA en este periodo" : null],
      [`OMIE + SSAA ${textoPeriodo()}`, om == null ? null : om + (ss ?? 0)],
      ultOmie ? [`Último día (${fechaLarga(ultOmie)})`, D.omie.diario[ultOmie]] : ["Último día", null],
    ]);
  }

  // Etiquetas de hora de un día: 24 h normales; 23 h (marzo) sin la 2; 25 h (octubre) con la 2 repetida.
  const horasDelDia = (n) => (n === 23 ? [0, 1, ...Array.from({ length: 21 }, (_, i) => i + 3)]
    : n === 25 ? [0, 1, 2, "2b", ...Array.from({ length: 21 }, (_, i) => i + 3)]
      : Array.from({ length: n }, (_, i) => i)).map(String);

  // Fila «Día»: días del año y mes seleccionados. Solo cambia el gráfico horario.
  function pintarDias() {
    const fila = document.getElementById("fila-dia");
    const prefijo = `${estado.anio}-${estado.mes}-`;
    const dias = estado.mes === "todos" ? [] : Object.keys(window.OMIE_HORAS).filter((k) => k.startsWith(prefijo));
    fila.hidden = estado.pestana !== "omie" || !dias.length;
    if (fila.hidden) return;
    document.getElementById("etiqueta-dia").textContent = `Día (${MESES[Number(estado.mes) - 1]} ${estado.anio})`;
    const caja = document.getElementById("filtro-dia");
    caja.classList.add("dias");
    const opciones = [null, ...dias];
    caja.replaceChildren(...opciones.map((d) => {
      const b = document.createElement("button");
      b.textContent = d ? String(Number(d.slice(8))) : "Media";
      b.title = d ? fechaLarga(d) : "Media por hora del periodo filtrado";
      b.setAttribute("aria-pressed", String(d === estado.dia));
      b.addEventListener("click", () => {
        estado.dia = d === estado.dia ? null : d;
        pintarDias();
        pintarHorario();
      });
      return b;
    }));
  }

  function pintarHorario() {
    let etiquetas, valores, titulo;
    if (estado.dia) {
      valores = window.OMIE_HORAS[estado.dia];
      etiquetas = horasDelDia(valores.length);
      const m = valores.reduce((a, b) => a + b, 0) / valores.length;
      titulo = `${fechaLarga(estado.dia)} · media ${n1(m)} €/MWh`;
    } else {
      valores = estado.mes === "todos"
        ? D.omie.horario_anio[estado.anio]
        : D.omie.horario_mes[`${estado.anio}-${estado.mes}`];
      etiquetas = valores.map((_, h) => String(h));
      titulo = `media por hora · ${textoPeriodo()}`;
    }
    document.getElementById("t-omie-horario").textContent = titulo;
    barrasColor("g-omie-horario", etiquetas, valores, { titulo: "OMIE", etiquetaX: "Hora" });
    graficos["g-omie-horario"].options.plugins.datalabels.formatter = (v) => n0(v);
    graficos["g-omie-horario"].update();
  }

  // ---------- TTF ----------
  function pintarTtf() {
    const anios = aniosDe("ttf");
    barrasColor("g-ttf-anual", anios, anios.map((a) => D.ttf.anual[a]), {
      titulo: "TTF", resaltar: anios.indexOf(estado.anio), onClick: (i) => elegirAnio(anios[i]),
    });
    document.getElementById("t-ttf-mensual").textContent = estado.anio;
    barrasColor("g-ttf-mensual", MESES, mesesDelAnio("ttf"), {
      titulo: "TTF", resaltar: mesIndice(), onClick: (i) => elegirMes(String(i + 1).padStart(2, "0")),
    });
    document.getElementById("t-ttf-diario").textContent = textoPeriodo();
    areaDiaria("g-ttf-diario", "ttf", AZUL, "rgba(47,128,237,.18)");

    const prefijo = estado.mes === "todos" ? `${estado.anio}-` : `${estado.anio}-${estado.mes}-`;
    const diasTtf = Object.entries(D.ttf.diario).filter(([k]) => k.startsWith(prefijo));
    const maxTtf = diasTtf.reduce((m, e) => (e[1] > m[1] ? e : m), diasTtf[0]);
    const ultTtf = ultimoDiaPeriodo("ttf");
    kpis("kpis-ttf", [
      [`TTF media ${textoPeriodo()}`, mediaPeriodo("ttf")],
      [`Máximo diario ${textoPeriodo()}`, maxTtf[1], fechaLarga(maxTtf[0])],
      [`Último día (${fechaLarga(ultTtf)})`, D.ttf.diario[ultTtf]],
    ]);
  }

  // ---------- Europa (hoja Resumen del informe) ----------
  const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const SIGLAS = ["MIBGAS", "TTF", "PSV", "PEG", "OMIE"];
  const nombreMercado = (n) => n.replace(/\s*\(.*\)/, "").split(/\s+/)
    .map((w) => (SIGLAS.includes(w) ? w : w === "SPOT" ? "spot" : w[0] + w.slice(1).toLowerCase()))
    .join(" ").replace("Paises", "Países");
  const etiquetaMes = (k) => `${MESES[Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`;

  // Sombrea la zona de futuros y la rotula.
  const bandaFuturos = (desde, texto) => ({
    id: "bandaFuturos",
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: { x } } = chart;
      if (desde == null || desde >= chart.data.labels.length) return;
      const paso = x.getPixelForValue(1) - x.getPixelForValue(0);
      const x0 = x.getPixelForValue(desde) - paso / 2;
      ctx.save();
      ctx.fillStyle = "rgba(120,130,150,.10)";
      ctx.fillRect(x0, a.top, a.right - x0, a.bottom - a.top);
      ctx.strokeStyle = "#b5bcc8";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x0, a.top); ctx.lineTo(x0, a.bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#5c6370";
      ctx.font = `600 12px ${Chart.defaults.font.family}`;
      ctx.fillText(texto, x0 + 8, a.top + 14);
      ctx.restore();
    },
  });

  // Media del año en curso con precios reales, ponderada por días: cada mes cerrado pesa sus días
  // y el mes en curso los días transcurridos hasta la fecha del informe. Sin futuros.
  function mediaRealPonderada(serie, E) {
    const anio = E.mes_en_curso.slice(0, 4);
    const diaInforme = Number(E.fecha_informe.slice(8, 10));
    let suma = 0, dias = 0;
    E.meses.forEach((k, i) => {
      if (!k.startsWith(anio) || k > E.mes_en_curso || serie[i] == null) return;
      const [a, m] = k.split("-").map(Number);
      const peso = k === E.mes_en_curso ? diaInforme : new Date(a, m, 0).getDate();
      suma += serie[i] * peso;
      dias += peso;
    });
    return dias ? suma / dias : null;
  }

  // El color sigue al mercado (posición en el informe), aunque se oculten otros.
  const colorDe = (n) => {
    const E = window.EUROPA;
    for (const bloque of [E.electricidad, E.gas]) {
      const i = Object.keys(bloque).indexOf(n);
      if (i >= 0) return SERIES[i % SERIES.length];
    }
    return "#5c6370";
  };

  const CODIGOS = { "España": "ES", "Portugal": "PT", "Francia": "FR", "Alemania": "DE", "Italia": "IT", "Países Bajos": "NL" };

  function mediasEuropa(id, bloque, E, yMax) {
    const nombres = Object.keys(bloque);
    const valores = nombres.map((n) => mediaRealPonderada(bloque[n].mensual, E));
    grafico(id, {
      type: "bar",
      data: {
        labels: nombres.map((n) => CODIGOS[nombreMercado(n)] || nombreMercado(n).slice(0, 3)),
        datasets: [{
          label: `Media ${E.mes_en_curso.slice(0, 4)} (real, ponderada)`,
          data: valores, backgroundColor: nombres.map(colorDe),
          borderRadius: 4, borderSkipped: "start", maxBarThickness: 36,
          categoryPercentage: 0.92, barPercentage: 0.92,
        }],
      },
      options: {
        layout: { padding: { top: 0, right: 0 } },
        scales: {
          x: ejeX({ ticks: { maxRotation: 0 } }),
          y: ejeY({ beginAtZero: true, max: yMax }),
        },
        plugins: {
          title: {
            display: true, text: `Promedio ${E.mes_en_curso.slice(0, 4)}`, color: "#1f2328",
            font: { size: 13, weight: "600" }, padding: { top: 0, bottom: 2 },
          },
          subtitle: {
            display: true, color: "#5c6370", font: { size: 11 }, padding: { bottom: 12 },
            text: `real, ponderado hasta el ${Number(E.fecha_informe.slice(8, 10))} ${MESES[Number(E.mes_en_curso.slice(5)) - 1]}`,
          },
          tooltip: { callbacks: {
            title: (items) => nombreMercado(nombres[items[0].dataIndex]),
            label: (c) => `${c.dataset.label}: ${n1(c.parsed.y)} €/MWh`,
          } },
          datalabels: {
            display: true, anchor: "end", align: "end", rotation: -90, offset: 2,
            color: "#1f2328", font: { size: 11, weight: "600" }, formatter: (v) => n1(v),
          },
        },
      },
    });
    return valores;
  }

  function graficoEuropa(id, bloque, E, yMax, sinEjeY) {
    const iCurso = E.meses.indexOf(E.mes_en_curso);
    const iFut = iCurso + 1;
    const nombres = Object.keys(bloque);
    const tipo = (i) => (i < iCurso ? "Definitivo" : i === iCurso ? "Mes en curso (real, parcial)" : "Futuro");
    grafico(id, {
      type: "line",
      data: {
        labels: E.meses.map(etiquetaMes),
        datasets: nombres.map((n, k) => ({
          label: nombreMercado(n),
          data: bloque[n].mensual,
          borderColor: colorDe(n), backgroundColor: colorDe(n),
          borderWidth: 2, tension: 0.2, spanGaps: false,
          pointRadius: bloque[n].mensual.map((_, i) => (i >= iFut ? 3 : 0)),
          pointBackgroundColor: "#ffffff", pointBorderWidth: 1.5, pointHoverRadius: 5, pointHitRadius: 10,
          segment: {
            borderDash: (c) => (c.p1DataIndex > iCurso ? [6, 4] : c.p1DataIndex === iCurso ? [2, 3] : undefined),
          },
        })),
      },
      options: {
        layout: { padding: { top: 6, right: 8 } },
        interaction: { mode: "index", intersect: false },
        scales: { x: ejeX({ ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 24 } }), y: ejeY({ beginAtZero: true, max: yMax, ticks: { display: !sinEjeY, callback: (v) => (Number.isInteger(v) ? n0(v) : n1(v)) } }) },
        plugins: {
          legend: { display: true, position: "top", align: "start", labels: { usePointStyle: true, pointStyle: "line", boxWidth: 24, padding: 14 } },
          tooltip: {
            itemSort: (a, b) => b.parsed.y - a.parsed.y,
            callbacks: {
              title: (items) => `${items[0].label} · ${tipo(items[0].dataIndex)}`,
              label: (c) => `${c.dataset.label}: ${n1(c.parsed.y)} €/MWh`,
            },
          },
        },
      },
      plugins: [bandaFuturos(iFut, `Futuros · cotización del ${E.fecha_informe.split("-").reverse().join("/")}`)],
    });
  }

  function anualesEuropa(id, bloque, E) {
    const nombres = Object.keys(bloque);
    const tonos = ["#257de0", "#6a4ce2"];
    grafico(id, {
      type: "bar",
      data: {
        labels: nombres.map(nombreMercado),
        datasets: E.anuales.map((a, j) => ({
          label: `${a} (futuro)`,
          data: nombres.map((n) => bloque[n].anual[j]),
          backgroundColor: tonos[j] + "55", borderColor: tonos[j], borderWidth: 1.5,
          borderDash: [4, 3], borderRadius: 4, borderSkipped: "start",
          // Barras de cada mercado pegadas entre sí; con pocos mercados el grupo se estrecha.
          barPercentage: 0.96, categoryPercentage: nombres.length <= 2 ? 0.55 : 0.5,
        })),
      },
      options: {
        layout: { padding: nombres.length <= 2 ? { top: 8, left: 70, right: 70 } : { top: 8 } },
        scales: { x: ejeX(), y: ejeY({ beginAtZero: true, grace: "12%" }) },
        plugins: {
          legend: { display: true, position: "top", align: "start", labels: { boxWidth: 14, padding: 12 } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${n1(c.parsed.y)} €/MWh` } },
          datalabels: {
            display: (c) => c.dataset.data[c.dataIndex] != null,
            anchor: "end", align: "end", offset: 2, color: "#1f2328", font: { size: 10 }, formatter: (v) => n1(v),
          },
        },
      },
    });
  }

  function tablaEuropa(id, bloque, E, conMedia) {
    const iCurso = E.meses.indexOf(E.mes_en_curso);
    const clase = (i) => (i < iCurso ? "" : i === iCurso ? "curso" : "futuro");
    const tabla = document.getElementById(id);
    const el = (tag, texto, cls, extra = {}) => {
      const e = document.createElement(tag);
      if (texto != null) e.textContent = texto;
      if (cls) e.className = cls;
      Object.assign(e, extra);
      return e;
    };
    const thead = el("thead");
    const g = el("tr", null, "grupo");
    const anio = E.mes_en_curso.slice(0, 4);
    g.append(el("th"),
      ...(conMedia ? [el("th", "Real", "media")] : []),
      el("th", "Precio definitivo", "", { colSpan: iCurso }),
      el("th", "En curso", "curso"),
      el("th", "Futuros mensuales", "futuro", { colSpan: E.meses.length - iCurso - 1 }),
      el("th", "Futuros anuales", "futuro", { colSpan: E.anuales.length }));
    const h = el("tr");
    h.append(el("th", "€/MWh"),
      ...(conMedia ? [el("th", `Media ${anio}`, "media", { title: "Media real del año en curso ponderada por días (mes en curso hasta la fecha del informe)" })] : []),
      ...E.meses.map((m, i) => el("th", etiquetaMes(m), clase(i))),
      ...E.anuales.map((a) => el("th", a, "futuro")));
    thead.append(g, h);
    const tbody = el("tbody");
    Object.keys(bloque).forEach((n, k) => {
      const tr = el("tr");
      const td0 = el("td");
      const sw = el("span", null, "muestra"); sw.style.background = colorDe(n);
      td0.append(sw, nombreMercado(n));
      const media = conMedia ? mediaRealPonderada(bloque[n].mensual, E) : null;
      tr.append(td0,
        ...(conMedia ? [el("td", media == null ? "–" : n1(media), "media")] : []),
        ...bloque[n].mensual.map((v, i) => el("td", v == null ? "–" : n1(v), clase(i))),
        ...bloque[n].anual.map((v) => el("td", v == null ? "–" : n1(v), "futuro")));
      tbody.append(tr);
    });
    tabla.replaceChildren(thead, tbody);
  }

  function pintarEuropa() {
    const E = window.EUROPA;
    if (!E) return;
    const iCurso = E.meses.indexOf(E.mes_en_curso);
    const caja = document.getElementById("europa-resumen");
    caja.replaceChildren();
    const b = (t) => { const s = document.createElement("strong"); s.textContent = t; return s; };
    caja.append("Definitivo hasta ", b(iCurso > 0 ? etiquetaMes(E.meses[iCurso - 1]) : "–"),
      " · mes en curso ", b(etiquetaMes(E.mes_en_curso)),
      " · futuros desde ", b(etiquetaMes(E.meses[iCurso + 1])),
      `, según el informe del ${fechaLarga(E.fecha_informe)}.`);
    // Mercados quitados a petición: en gas solo MIBGAS y TTF; en electricidad sin Portugal ni Países Bajos.
    const OCULTOS = ["PSV SPOT", "PEG SPOT", "PORTUGAL", "PAISES BAJOS", "PAÍSES BAJOS"];
    const filtrar = (b) => Object.fromEntries(Object.entries(b).filter(([n]) => !OCULTOS.includes(n.trim().toUpperCase())));
    const gas = filtrar(E.gas);
    const elec = filtrar(E.electricidad);
    // Misma escala en las barras de media y en las líneas para poder compararlas.
    const todos = Object.values(elec).flatMap((x) => x.mensual).filter((v) => v != null);
    const yMax = Math.ceil(Math.max(...todos) * 1.08 / 25) * 25;
    mediasEuropa("g-eu-elec-media", elec, E, yMax);
    graficoEuropa("g-eu-elec", elec, E, yMax, true);
    graficoEuropa("g-eu-gas", gas, E);
    tablaEuropa("t-eu-elec", elec, E, true);
    tablaEuropa("t-eu-gas", gas, E);
    anualesEuropa("g-eu-elec-anual", elec, E);
    anualesEuropa("g-eu-gas-anual", gas, E);
  }

  // ---------- Pestañas ----------
  function actualizar() {
    for (const p of ["omie", "ttf", "europa"]) document.getElementById(`pestana-${p}`).hidden = p !== estado.pestana;
    document.querySelectorAll(".pestanas button").forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.pestana === estado.pestana)));
    document.getElementById("filtros").hidden = estado.pestana === "europa";
    if (estado.pestana === "europa") { pintarEuropa(); return; }
    asegurarFiltros();
    pintarFiltros();
    pintarDias();
    if (estado.pestana === "omie") pintarOmie(); else pintarTtf();
  }

  document.querySelectorAll(".pestanas button").forEach((b) =>
    b.addEventListener("click", () => {
      estado.pestana = b.dataset.pestana;
      history.replaceState(null, "", `#${estado.pestana}`);
      actualizar();
    }));

  if (["#ttf", "#europa"].includes(location.hash)) estado.pestana = location.hash.slice(1);

  document.getElementById("actualizado").textContent = `Datos hasta el ${fechaLarga(D.actualizado)}`;
  actualizar();
})();
