const contenedor = document.getElementById('contenedor-grafico-principal');
const selectorTiempo = document.getElementById('selector-tiempo');
const selectorMercado = document.getElementById('selector-mercado');
const tituloMercado = document.getElementById('titulo-mercado');
const inputLotes = document.getElementById('input-lotes');
const inputSL = document.getElementById('input-sl');
const inputTP = document.getElementById('input-tp');
const inputRiesgo = document.getElementById('input-riesgo');
const btnCalcularRiesgo = document.getElementById('btn-calcular-riesgo');
const badgeMercado = document.getElementById('badge-estado-mercado');

// V1.7 y V1.8: HERRAMIENTAS VISUALES (SL, TP Y REGLA)
const btnSetSL = document.getElementById('btn-set-sl');
const btnSetTP = document.getElementById('btn-set-tp');
let seleccionandoSL = false;
let seleccionandoTP = false;
let lineaVisualSL = null;
let lineaVisualTP = null;

const btnRegla = document.getElementById('btn-regla');
const tooltipRegla = document.getElementById('tooltip-regla');
const reglaPips = document.getElementById('regla-pips');
const reglaVelas = document.getElementById('regla-velas');
let midiendo = false;
let puntoInicioMedicion = null;

let grafico;
let serieVelas, serieEMA30, serieEMA50, serieRSI, serieMACD, serieMACDSignal, serieMACDHist;

// --- V1.6: MEMORIA TOTAL DE LA PLATAFORMA ---
let capitalVirtual = parseFloat(localStorage.getItem('enlace_capital_guardado')) || 10000.0;
let historialOperaciones = JSON.parse(localStorage.getItem('enlace_historial_trades')) || [];

// Recuperar mercado y tiempo guardado
if(localStorage.getItem('enlace_mercado')) selectorMercado.value = localStorage.getItem('enlace_mercado');
if(localStorage.getItem('enlace_tiempo')) selectorTiempo.value = localStorage.getItem('enlace_tiempo');

let operacionActiva = null;
let precioActual = 0;

const btnComprar = document.getElementById('btn-trading-comprar');
const btnVender = document.getElementById('btn-trading-vender');
const displayBalance = document.getElementById('balance-display');
const panelSimulador = document.querySelector('.tarjeta-balance');
const textoOperacion = document.createElement('p');
textoOperacion.style.marginTop = "10px";
textoOperacion.style.fontSize = "0.9rem";
panelSimulador.appendChild(textoOperacion);

displayBalance.innerText = `$${capitalVirtual.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
actualizarTituloMercado();

function actualizarTituloMercado() {
    const textoOpcion = selectorMercado.options[selectorMercado.selectedIndex].text;
    tituloMercado.innerText = textoOpcion.substring(textoOpcion.indexOf(" ") + 1);
}

// --- ESTADO DEL MERCADO ---
function actualizarEstadoMercado() {
    if (modoReplay || seleccionandoPunto) {
        badgeMercado.innerHTML = "⏪ Modo Simulación";
        badgeMercado.style.color = "#f39c12"; badgeMercado.style.backgroundColor = "#f39c1220";
        return;
    }
    const ahora = new Date();
    const dia = ahora.getUTCDay();
    const hora = ahora.getUTCHours();
    let abierto = true;
    const esCripto = selectorMercado.value.includes('BTC') || selectorMercado.value.includes('ETH');
    
    if (!esCripto) {
        if (dia === 6) abierto = false; 
        if (dia === 5 && hora >= 22) abierto = false; 
        if (dia === 0 && hora < 22) abierto = false; 
    }

    if (abierto) {
        badgeMercado.innerHTML = "🟢 Mercado Abierto";
        badgeMercado.style.color = "#00b894"; badgeMercado.style.backgroundColor = "#00b89420";
    } else {
        badgeMercado.innerHTML = "🔴 Mercado Cerrado";
        badgeMercado.style.color = "#d63031"; badgeMercado.style.backgroundColor = "#d6303120";
    }
}
setInterval(actualizarEstadoMercado, 60000);

// --- LÓGICA DE RESETEO DE CUENTA ---
const btnOpcionesCuenta = document.getElementById('btn-opciones-cuenta');
const panelReseteo = document.getElementById('panel-reseteo');
const btnConfirmarReset = document.getElementById('btn-confirmar-reset');
const selectorCapital = document.getElementById('selector-capital');

btnOpcionesCuenta.addEventListener('click', () => { panelReseteo.style.display = panelReseteo.style.display === 'none' ? 'block' : 'none'; });

btnConfirmarReset.addEventListener('click', () => {
    const confirmacion = confirm("⚠️ ADVERTENCIA ⚠️\n\n¿Estás seguro de reiniciar la cuenta?");
    if (confirmacion) {
        capitalVirtual = parseFloat(selectorCapital.value);
        localStorage.setItem('enlace_capital_guardado', capitalVirtual); 
        historialOperaciones = [];
        localStorage.removeItem('enlace_historial_trades');
        displayBalance.innerText = `$${capitalVirtual.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        panelReseteo.style.display = 'none'; 
        alert("Cuenta reiniciada exitosamente.");
    }
});

let intervaloEnVivo, intervaloReplay;
let modoReplay = false, seleccionandoPunto = false, reproduciendo = false;
let datosCompletosCrudos = [], datosVisibles = [], velasOcultas = [];

const btnReplay = document.getElementById('btn-replay');
const controlesReplay = document.getElementById('controles-replay');
const btnPlayPausa = document.getElementById('btn-play-pausa');
const btnRetroceder = document.getElementById('btn-retroceder');
const btnAvanzar = document.getElementById('btn-avanzar');

async function cargarDatos(mercado, temporalidad, centrarCamara = false) {
    if (modoReplay || seleccionandoPunto) return; 
    try {
        const respuesta = await fetch(`https://enlace-backend-8pmx.onrender.com/api/velas/${mercado}/${temporalidad}`);
        if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);
        datosCompletosCrudos = await respuesta.json();
        
        if (datosCompletosCrudos.length > 0) {
            serieVelas.setData(datosCompletosCrudos.map(d => ({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close })));
            serieEMA30.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.ema30 })));
            serieEMA50.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.ema50 })));
            serieRSI.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.rsi14 })));
            serieMACD.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.macd })));
            serieMACDSignal.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.macd_signal })));
            serieMACDHist.setData(datosCompletosCrudos.map(d => ({ time: d.time, value: d.macd_hist, color: d.macd_hist >= 0 ? 'rgba(0, 184, 148, 0.5)' : 'rgba(214, 48, 49, 0.5)' })));
            
            precioActual = datosCompletosCrudos[datosCompletosCrudos.length - 1].close;
            evaluarOperacion();
            if (centrarCamara) grafico.timeScale().fitContent();
        }
    } catch (error) { console.error("Fallo de conexión:", error); }
}

function iniciarGraficoBase() {
    contenedor.innerHTML = '';
    contenedor.appendChild(tooltipRegla); // 🚀 Rescatamos la cajita y la volvemos a meter
    grafico = LightweightCharts.createChart(contenedor, {
        autoSize: true, layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#666' },
        grid: { vertLines: { color: 'rgba(150, 150, 150, 0.2)' }, horzLines: { color: 'rgba(150, 150, 150, 0.2)' } },
        timeScale: { timeVisible: true },
        localization: {
            locale: 'es-MX',
            timeFormatter: (time) => {
                const date = new Date(time * 1000);
                return date.toLocaleString('es-MX', { timeZone: 'America/Mexico_City', hour12: false, hour: '2-digit', minute: '2-digit' });
            }
        }
    });

    serieVelas = grafico.addCandlestickSeries({ upColor: '#00b894', downColor: '#d63031', borderVisible: false, wickUpColor: '#00b894', wickDownColor: '#d63031', priceFormat: { type: 'price', precision: 5, minMove: 0.00001 } });
    serieEMA30 = grafico.addLineSeries({ color: '#0984e3', lineWidth: 2, title: 'EMA 30', priceFormat: { type: 'price', precision: 5, minMove: 0.00001 } });
    serieEMA50 = grafico.addLineSeries({ color: '#f39c12', lineWidth: 2, title: 'EMA 50', priceFormat: { type: 'price', precision: 5, minMove: 0.00001 } });
    serieRSI = grafico.addLineSeries({ color: '#9b59b6', lineWidth: 2, title: 'RSI 14', priceScaleId: 'escala-rsi' });
    serieMACDHist = grafico.addHistogramSeries({ priceScaleId: 'escala-macd' });
    serieMACD = grafico.addLineSeries({ color: '#2980b9', lineWidth: 2, title: 'MACD', priceScaleId: 'escala-macd' });
    serieMACDSignal = grafico.addLineSeries({ color: '#e74c3c', lineWidth: 1, title: 'Señal', priceScaleId: 'escala-macd' });

    grafico.priceScale('right').applyOptions({ scaleMargins: { top: 0.05, bottom: 0.4 } });
    grafico.priceScale('escala-rsi').applyOptions({ scaleMargins: { top: 0.65, bottom: 0.2 } });
    grafico.priceScale('escala-macd').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

    // V1.6: APLICAR MEMORIA DE INDICADORES
    const chkEma30 = document.getElementById('chk-ema30');
    const chkEma50 = document.getElementById('chk-ema50');
    const chkRsi = document.getElementById('chk-rsi');
    const chkMacd = document.getElementById('chk-macd');

    if(localStorage.getItem('ind_ema30') === 'false') { chkEma30.checked = false; serieEMA30.applyOptions({visible: false}); }
    if(localStorage.getItem('ind_ema50') === 'false') { chkEma50.checked = false; serieEMA50.applyOptions({visible: false}); }
    if(localStorage.getItem('ind_rsi') === 'false') { chkRsi.checked = false; serieRSI.applyOptions({visible: false}); }
    if(localStorage.getItem('ind_macd') === 'false') { 
        chkMacd.checked = false; 
        serieMACD.applyOptions({visible: false}); serieMACDSignal.applyOptions({visible: false}); serieMACDHist.applyOptions({visible: false});
    }

    // Funciones para guardar cuando le das clic a un checkbox
    chkEma30.addEventListener('change', (e) => { serieEMA30.applyOptions({ visible: e.target.checked }); localStorage.setItem('ind_ema30', e.target.checked); });
    chkEma50.addEventListener('change', (e) => { serieEMA50.applyOptions({ visible: e.target.checked }); localStorage.setItem('ind_ema50', e.target.checked); });
    chkRsi.addEventListener('change', (e) => { serieRSI.applyOptions({ visible: e.target.checked }); localStorage.setItem('ind_rsi', e.target.checked); });
    chkMacd.addEventListener('change', (e) => {
        serieMACD.applyOptions({ visible: e.target.checked }); serieMACDSignal.applyOptions({ visible: e.target.checked }); serieMACDHist.applyOptions({ visible: e.target.checked });
        localStorage.setItem('ind_macd', e.target.checked);
    });

    actualizarEstadoMercado();
    cargarDatos(selectorMercado.value, selectorTiempo.value, true);
    intervaloEnVivo = setInterval(() => { cargarDatos(selectorMercado.value, selectorTiempo.value, false); }, 5000);

   grafico.subscribeClick((param) => {
        // V1.8: LÓGICA DE LA REGLA DE MEDICIÓN
        if (midiendo) {
            if (!puntoInicioMedicion) {
                // Primer clic: anclar el inicio
                if (!param.point || !param.time) return;
                puntoInicioMedicion = param;
                tooltipRegla.style.display = 'block';
            } else {
                // Segundo clic: soltar y apagar la regla
                midiendo = false;
                puntoInicioMedicion = null;
                tooltipRegla.style.display = 'none';
                btnRegla.innerText = '📏 Medir';
                btnRegla.style.backgroundColor = "var(--fondo-principal)";
                contenedor.style.cursor = 'default';
            }
            return; // Detiene el código aquí para no activar otra cosa por accidente
        }

        // V1.7: CAPTURAR PRECIO PARA STOP LOSS
        if (seleccionandoSL) {
            if (!param.point) return;
            const precioClic = serieVelas.coordinateToPrice(param.point.y);
            inputSL.value = precioClic.toFixed(5);
            actualizarLineaVisual('SL', precioClic);
            seleccionandoSL = false;
            contenedor.style.cursor = 'default';
            btnSetSL.innerText = '🎯';
            return; 
        }

        // V1.7: CAPTURAR PRECIO PARA TAKE PROFIT
        if (seleccionandoTP) {
            if (!param.point) return;
            const precioClic = serieVelas.coordinateToPrice(param.point.y);
            inputTP.value = precioClic.toFixed(5);
            actualizarLineaVisual('TP', precioClic);
            seleccionandoTP = false;
            contenedor.style.cursor = 'default';
            btnSetTP.innerText = '🎯';
            return;
        }

        if (!seleccionandoPunto) return;
        if (!param.time) { alert("⚠️ Por favor, haz clic directamente SOBRE una de las velas."); return; }

        const indexCorte = datosCompletosCrudos.findIndex(d => d.time === param.time);

        datosVisibles = datosCompletosCrudos.slice(0, indexCorte + 1);
        velasOcultas = datosCompletosCrudos.slice(indexCorte + 1);

        serieVelas.setData(datosVisibles.map(d => ({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close })));
        serieEMA30.setData(datosVisibles.map(d => ({ time: d.time, value: d.ema30 })));
        serieEMA50.setData(datosVisibles.map(d => ({ time: d.time, value: d.ema50 })));
        serieRSI.setData(datosVisibles.map(d => ({ time: d.time, value: d.rsi14 })));
        serieMACD.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd })));
        serieMACDSignal.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd_signal })));
        serieMACDHist.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd_hist, color: d.macd_hist >= 0 ? 'rgba(0, 184, 148, 0.5)' : 'rgba(214, 48, 49, 0.5)' })));
        
        precioActual = datosVisibles[datosVisibles.length - 1].close;
        evaluarOperacion();
        grafico.timeScale().fitContent();

        seleccionandoPunto = false;
        contenedor.style.border = "none";
        btnReplay.innerText = "⏹️ Salir del Replay";
        btnReplay.style.backgroundColor = "#d63031"; 
        btnReplay.style.color = "white";
        controlesReplay.style.display = "flex"; 
        modoReplay = true;
        actualizarEstadoMercado();
        alternarReproduccion(true); 
    });
}

function actualizarConfiguracion() {
    if(modoReplay || seleccionandoPunto) btnReplay.click(); 
    actualizarTituloMercado();
    actualizarEstadoMercado();
    
    // Guardar en memoria la decisión
    localStorage.setItem('enlace_mercado', selectorMercado.value);
    localStorage.setItem('enlace_tiempo', selectorTiempo.value);

    cargarDatos(selectorMercado.value, selectorTiempo.value, true);
}

selectorTiempo.addEventListener('change', actualizarConfiguracion);
selectorMercado.addEventListener('change', actualizarConfiguracion);

function alternarReproduccion(forzarPlay = null) {
    if (forzarPlay === true || (forzarPlay === null && !reproduciendo)) {
        intervaloReplay = setInterval(avanzarVela, 1500); 
        reproduciendo = true;
        btnPlayPausa.innerText = "⏸️ Pausar";
    } else {
        clearInterval(intervaloReplay);
        reproduciendo = false;
        btnPlayPausa.innerText = "▶️ Reproducir";
    }
}

function avanzarVela() {
    if (velasOcultas.length > 0) {
        const nuevaVela = velasOcultas.shift();
        datosVisibles.push(nuevaVela);
        
        serieVelas.update({ time: nuevaVela.time, open: nuevaVela.open, high: nuevaVela.high, low: nuevaVela.low, close: nuevaVela.close });
        serieEMA30.update({ time: nuevaVela.time, value: nuevaVela.ema30 });
        serieEMA50.update({ time: nuevaVela.time, value: nuevaVela.ema50 });
        serieRSI.update({ time: nuevaVela.time, value: nuevaVela.rsi14 });
        serieMACD.update({ time: nuevaVela.time, value: nuevaVela.macd });
        serieMACDSignal.update({ time: nuevaVela.time, value: nuevaVela.macd_signal });
        serieMACDHist.update({ time: nuevaVela.time, value: nuevaVela.macd_hist, color: nuevaVela.macd_hist >= 0 ? 'rgba(0, 184, 148, 0.5)' : 'rgba(214, 48, 49, 0.5)' });
        
        precioActual = nuevaVela.close;
        evaluarOperacion();
    } else { alternarReproduccion(false); }
}

function retrocederVela() {
    if (datosVisibles.length > 10) { 
        const velaRemovida = datosVisibles.pop(); 
        velasOcultas.unshift(velaRemovida); 
        
        serieVelas.setData(datosVisibles.map(d => ({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close })));
        serieEMA30.setData(datosVisibles.map(d => ({ time: d.time, value: d.ema30 })));
        serieEMA50.setData(datosVisibles.map(d => ({ time: d.time, value: d.ema50 })));
        serieRSI.setData(datosVisibles.map(d => ({ time: d.time, value: d.rsi14 })));
        serieMACD.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd })));
        serieMACDSignal.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd_signal })));
        serieMACDHist.setData(datosVisibles.map(d => ({ time: d.time, value: d.macd_hist, color: d.macd_hist >= 0 ? 'rgba(0, 184, 148, 0.5)' : 'rgba(214, 48, 49, 0.5)' })));
        
        precioActual = datosVisibles[datosVisibles.length - 1].close;
        evaluarOperacion();
    }
}

btnReplay.addEventListener('click', () => {
    if (!modoReplay && !seleccionandoPunto) {
        seleccionandoPunto = true;
        btnReplay.innerText = "👉 Selecciona una vela";
        btnReplay.style.backgroundColor = "#f39c12"; 
        contenedor.style.border = "3px dashed #d63031"; 
    } else {
        seleccionandoPunto = false; modoReplay = false; clearInterval(intervaloReplay);
        contenedor.style.border = "none"; controlesReplay.style.display = "none";
        btnReplay.innerText = "⏪ Activar Replay";
        btnReplay.style.backgroundColor = "var(--fondo-principal)"; btnReplay.style.color = "var(--texto-principal)";
        actualizarEstadoMercado();
        cargarDatos(selectorMercado.value, selectorTiempo.value, true);
    }
});
btnPlayPausa.addEventListener('click', () => alternarReproduccion());
btnAvanzar.addEventListener('click', avanzarVela);
btnRetroceder.addEventListener('click', retrocederVela);


// --- V1.6: MATEMÁTICAS DE LA CALCULADORA DE RIESGO ---
btnCalcularRiesgo.addEventListener('click', () => {
    let slTexto = inputSL.value;
    let riesgoPorcentaje = parseFloat(inputRiesgo.value);

    if (precioActual === 0) return alert("Espera a que cargue el precio actual.");
    if (!slTexto) return alert("⚠️ Para calcular el riesgo necesitas escribir un Stop Loss primero.");
    if (riesgoPorcentaje <= 0) return alert("El riesgo debe ser mayor a 0.");

    let sl = parseFloat(slTexto);
    let distanciaEnPrecios = Math.abs(precioActual - sl);
    
    // Formula para Forex: (Distancia * 10,000) nos da los Pips exactos
    let pipsEnRiesgo = distanciaEnPrecios * 10000;
    
    if (pipsEnRiesgo === 0) return alert("El Stop Loss no puede ser exactamente igual al precio actual.");

    // ¿Cuánto dinero estás dispuesto a perder? (Ej. 1% de $10,000 = $100)
    let dineroEnRiesgo = capitalVirtual * (riesgoPorcentaje / 100);

    // Cada Pip vale $10 por Lote estándar. 
    // Lotes = Dinero a arriesgar / (Pips a perder * Valor de 1 pip)
    let lotajeCalculado = dineroEnRiesgo / (pipsEnRiesgo * 10);

    // Lo limitamos a dos decimales y lo ponemos en la caja
    inputLotes.value = lotajeCalculado.toFixed(2);
    
    // Efecto visual verde para confirmar
    btnCalcularRiesgo.innerText = "✅ Lotes Calculados";
    setTimeout(() => { btnCalcularRiesgo.innerText = "🧮 Auto-Calcular Lotes por SL"; }, 2000);
});


// --- LÓGICA DEL SIMULADOR ---
function evaluarOperacion() {
    if (!operacionActiva) {
        textoOperacion.innerHTML = "<em>Buscando oportunidades...</em>";
        return;
    }
    
    let diferencia = precioActual - operacionActiva.precioEntrada;
    let pips = (operacionActiva.tipo === 'COMPRA') ? diferencia * 10000 : -diferencia * 10000;
    let gananciaDinero = pips * 10 * operacionActiva.lotajeInicial; 
    let colorTexto = pips >= 0 ? '#00b894' : '#d63031';
    
    let textoSL = operacionActiva.sl ? `<br><span style="color:#d63031; font-size: 0.8rem;">SL: ${operacionActiva.sl}</span>` : '';
    let textoTP = operacionActiva.tp ? ` | <span style="color:#00b894; font-size: 0.8rem;">TP: ${operacionActiva.tp}</span>` : '';

    textoOperacion.innerHTML = `
        <strong>${operacionActiva.tipo} (Vol: ${operacionActiva.lotajeInicial})</strong><br>
        Entrada: ${operacionActiva.precioEntrada.toFixed(5)} | Actual: ${precioActual.toFixed(5)}
        ${textoSL}${textoTP}<br>
        <span style="color: ${colorTexto}; font-weight: bold; font-size: 1.1rem;">Rendimiento: ${pips.toFixed(1)} Pips ($${gananciaDinero.toFixed(2)})</span>
    `;

    if (operacionActiva.tipo === 'COMPRA') {
        if (operacionActiva.sl && precioActual <= operacionActiva.sl) manejarClicBoton('COMPRA', '🔴 Stop Loss Tocado');
        if (operacionActiva.tp && precioActual >= operacionActiva.tp) manejarClicBoton('COMPRA', '🟢 Take Profit Tocado');
    } else if (operacionActiva.tipo === 'VENTA') {
        if (operacionActiva.sl && precioActual >= operacionActiva.sl) manejarClicBoton('VENTA', '🔴 Stop Loss Tocado');
        if (operacionActiva.tp && precioActual <= operacionActiva.tp) manejarClicBoton('VENTA', '🟢 Take Profit Tocado');
    }
}

function manejarClicBoton(tipoOperacion, razonCierre = 'Manual') {
    if (precioActual === 0) return alert("Espera a que cargue el gráfico.");
    
    if (operacionActiva === null) {
        let lotaje = parseFloat(inputLotes.value) || 1.0;
        let sl = parseFloat(inputSL.value) || null;
        let tp = parseFloat(inputTP.value) || null;
        let modoActual = modoReplay ? 'Simulación (Replay)' : 'Tiempo Real';
        
        operacionActiva = { tipo: tipoOperacion, precioEntrada: precioActual, lotajeInicial: lotaje, modo: modoActual, sl: sl, tp: tp };
        
        inputLotes.disabled = true; inputSL.disabled = true; inputTP.disabled = true; inputRiesgo.disabled = true;
        
        if (tipoOperacion === 'COMPRA') { btnComprar.innerText = "❌ CERRAR COMPRA"; btnVender.style.display = "none"; } 
        else { btnVender.innerText = "❌ CERRAR VENTA"; btnComprar.style.display = "none"; }
        evaluarOperacion();
    } else {
        let diferencia = precioActual - operacionActiva.precioEntrada;
        let pips = (operacionActiva.tipo === 'COMPRA') ? diferencia * 10000 : -diferencia * 10000;
        let gananciaDinero = pips * 10 * operacionActiva.lotajeInicial;
        
        capitalVirtual += gananciaDinero;
        displayBalance.innerText = `$${capitalVirtual.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        localStorage.setItem('enlace_capital_guardado', capitalVirtual);
        
        const horaCierre = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

        const nuevoRegistro = {
            hora: horaCierre,
            modo: razonCierre !== 'Manual' ? razonCierre : operacionActiva.modo,
            tipo: operacionActiva.tipo,
            lotaje: operacionActiva.lotajeInicial,
            entrada: operacionActiva.precioEntrada.toFixed(5),
            salida: precioActual.toFixed(5),
            pips: pips.toFixed(1),
            ganancia: gananciaDinero
        };
        historialOperaciones.unshift(nuevoRegistro); 
        localStorage.setItem('enlace_historial_trades', JSON.stringify(historialOperaciones));
        
        if (razonCierre !== 'Manual') alert(`Operación cerrada automáticamente: ${razonCierre}`);

       operacionActiva = null;
        inputLotes.disabled = false; inputSL.disabled = false; inputTP.disabled = false; inputRiesgo.disabled = false;
        
        // V1.7: Borrar líneas visuales del gráfico al cerrar la operación
        actualizarLineaVisual('SL', null);
        actualizarLineaVisual('TP', null);
        inputSL.value = '';
        inputTP.value = '';

        btnComprar.innerText = "🟢 COMPRAR"; btnVender.innerText = "🔴 VENDER";
        btnComprar.style.display = "block"; btnVender.style.display = "block";
        evaluarOperacion();
    }
}

btnComprar.addEventListener('click', () => manejarClicBoton('COMPRA'));
btnVender.addEventListener('click', () => manejarClicBoton('VENTA'));

const modalHistorial = document.getElementById('modal-historial');
const btnAbrirHistorial = document.getElementById('btn-abrir-historial');
const btnCerrarHistorial = document.getElementById('btn-cerrar-historial');
const btnBorrarHistorial = document.getElementById('btn-borrar-historial');
const cuerpoTabla = document.getElementById('cuerpo-tabla-historial');

function dibujarTablaHistorial() {
    cuerpoTabla.innerHTML = '';
    if(historialOperaciones.length === 0){
        cuerpoTabla.innerHTML = '<tr><td colspan="8" style="text-align:center; color: var(--texto-secundario);">Aún no hay operaciones registradas.</td></tr>';
        return;
    }
    historialOperaciones.forEach(trade => {
        const fila = document.createElement('tr');
        const colorGanancia = trade.ganancia >= 0 ? '#00b894' : '#d63031';
        const signo = trade.ganancia >= 0 ? '+$' : '-$';
        let colorModo = '#0984e3'; 
        if (trade.modo.includes('Replay')) colorModo = '#f39c12'; 
        if (trade.modo.includes('Stop Loss')) colorModo = '#d63031'; 
        if (trade.modo.includes('Take Profit')) colorModo = '#00b894'; 

        fila.innerHTML = `
            <td><span style="color: var(--texto-secundario); font-size: 0.8rem;">${trade.hora || '--:--'}</span></td>
            <td><span class="etiqueta-modo" style="background-color: ${colorModo}20; color: ${colorModo};">${trade.modo}</span></td>
            <td><strong>${trade.tipo}</strong></td>
            <td>${trade.lotaje}</td>
            <td>${trade.entrada}</td>
            <td>${trade.salida}</td>
            <td style="color: ${colorGanancia}; font-weight: bold;">${trade.pips}</td>
            <td style="color: ${colorGanancia}; font-weight: bold;">${signo}${Math.abs(trade.ganancia).toFixed(2)}</td>
        `;
        cuerpoTabla.appendChild(fila);
    });
}
btnAbrirHistorial.addEventListener('click', () => { dibujarTablaHistorial(); modalHistorial.style.display = 'flex'; });
btnCerrarHistorial.addEventListener('click', () => { modalHistorial.style.display = 'none'; });
window.addEventListener('click', (evento) => { if (evento.target === modalHistorial) modalHistorial.style.display = 'none'; });
btnBorrarHistorial.addEventListener('click', () => {
    const seguro = confirm("¿Estás seguro de que quieres borrar todo tu historial de trading?");
    if(seguro) { historialOperaciones = []; localStorage.removeItem('enlace_historial_trades'); dibujarTablaHistorial(); }
});
// --- V1.7: FUNCIONES DE LÍNEAS VISUALES Y BOTONES SL/TP ---
function actualizarLineaVisual(tipo, precio) {
    if (tipo === 'SL') {
        if (lineaVisualSL) serieVelas.removePriceLine(lineaVisualSL);
        if (precio) {
            lineaVisualSL = serieVelas.createPriceLine({ price: precio, color: '#d63031', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: 'SL' });
        }
    } else if (tipo === 'TP') {
        if (lineaVisualTP) serieVelas.removePriceLine(lineaVisualTP);
        if (precio) {
            lineaVisualTP = serieVelas.createPriceLine({ price: precio, color: '#00b894', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: 'TP' });
        }
    }
}

inputSL.addEventListener('change', () => actualizarLineaVisual('SL', parseFloat(inputSL.value)));
inputTP.addEventListener('change', () => actualizarLineaVisual('TP', parseFloat(inputTP.value)));

btnSetSL.addEventListener('click', () => {
    seleccionandoSL = !seleccionandoSL;
    seleccionandoTP = false; 
    btnSetTP.innerText = '🎯';
    if (seleccionandoSL) {
        btnSetSL.innerText = '🛑';
        contenedor.style.cursor = 'crosshair';
    } else {
        btnSetSL.innerText = '🎯';
        contenedor.style.cursor = 'default';
    }
});

btnSetTP.addEventListener('click', () => {
    seleccionandoTP = !seleccionandoTP;
    seleccionandoSL = false;
    btnSetSL.innerText = '🎯';
    if (seleccionandoTP) {
        btnSetTP.innerText = '🟢';
        contenedor.style.cursor = 'crosshair';
    } else {
        btnSetTP.innerText = '🎯';
        contenedor.style.cursor = 'default';
    }
});
// 1. PRIMERO ENCENDEMOS LA GRÁFICA
iniciarGraficoBase();
// --- V1.8: SENSOR DE MOVIMIENTO DEL RATÓN PARA LA REGLA ---
grafico.subscribeCrosshairMove((param) => {
    if (!midiendo || !puntoInicioMedicion || !param.point || !param.time) return;

    // 1. Calcular Pips
    const precioInicio = serieVelas.coordinateToPrice(puntoInicioMedicion.point.y);
    const precioActual = serieVelas.coordinateToPrice(param.point.y);
    const diferenciaPrecios = precioActual - precioInicio;
    const pips = Math.abs(diferenciaPrecios * 10000).toFixed(1);

    // 2. Calcular Velas
    let indexInicio = datosCompletosCrudos.findIndex(d => d.time === puntoInicioMedicion.time);
    let indexActual = datosCompletosCrudos.findIndex(d => d.time === param.time);
    
    // Si la máquina del tiempo está prendida, busca en el pasado
    if (modoReplay) {
        indexInicio = datosVisibles.findIndex(d => d.time === puntoInicioMedicion.time);
        indexActual = datosVisibles.findIndex(d => d.time === param.time);
    }
    const velas = Math.abs(indexActual - indexInicio);

    // 3. Mover la cajita junto al ratón
    tooltipRegla.style.left = (param.point.x + 15) + 'px';
    tooltipRegla.style.top = (param.point.y + 15) + 'px';

    // 4. Escribir los datos en la cajita
    reglaPips.innerText = pips;
    reglaPips.style.color = diferenciaPrecios >= 0 ? '#00b894' : '#d63031'; // Verde si sube, Rojo si baja
    reglaVelas.innerText = velas;
});

// --- V1.8: BOTÓN DE ACTIVACIÓN DE LA REGLA ---
btnRegla.addEventListener('click', () => {
    midiendo = !midiendo;
    if (midiendo) {
        // Apagamos los botones de SL y TP por seguridad
        seleccionandoSL = false; seleccionandoTP = false;
        btnSetSL.innerText = '🎯'; btnSetTP.innerText = '🎯';
        
        btnRegla.innerText = '⏹️ Cancelar Regla';
        btnRegla.style.backgroundColor = "#0984e3";
        btnRegla.style.color = "white";
        contenedor.style.cursor = 'crosshair';
        puntoInicioMedicion = null;
    } else {
        btnRegla.innerText = '📏 Medir';
        btnRegla.style.backgroundColor = "var(--fondo-principal)";
        btnRegla.style.color = "var(--texto-principal)";
        contenedor.style.cursor = 'default';
        tooltipRegla.style.display = 'none';
    }
});

// 1. PRIMERO CREAMOS LA GRÁFICA
iniciarGraficoBase();

// 2. DESPUÉS LE PONEMOS EL SENSOR DE MOVIMIENTO PARA LA REGLA
grafico.subscribeCrosshairMove((param) => {
    if (!midiendo || !puntoInicioMedicion || !param.point || !param.time) return;

    // Calcular Pips
    const precioInicio = serieVelas.coordinateToPrice(puntoInicioMedicion.point.y);
    const precioActual = serieVelas.coordinateToPrice(param.point.y);
    const diferenciaPrecios = precioActual - precioInicio;
    const pips = Math.abs(diferenciaPrecios * 10000).toFixed(1);

    // Calcular Velas
    let indexInicio = datosCompletosCrudos.findIndex(d => d.time === puntoInicioMedicion.time);
    let indexActual = datosCompletosCrudos.findIndex(d => d.time === param.time);
    
    // Si la máquina del tiempo está prendida, busca en el pasado
    if (modoReplay) {
        indexInicio = datosVisibles.findIndex(d => d.time === puntoInicioMedicion.time);
        indexActual = datosVisibles.findIndex(d => d.time === param.time);
    }
    const velas = Math.abs(indexActual - indexInicio);

    // Mover la cajita junto al ratón
    tooltipRegla.style.left = (param.point.x + 15) + 'px';
    tooltipRegla.style.top = (param.point.y + 15) + 'px';

    // EreglaPips.style.color = diferenciaPrecios >= 0 ? '#00b894' : '#d63031';scribir los datos en la cajita
    reglaPips.innerText = pips;
    reglaPips.style.color = diferenciaPrecios >= 0 ? '#00b894' : '#d63031'; 
    reglaVelas.innerText = velas;
});