function inicializarCierreCaja() {
    const btnCerrar = document.querySelector('#btnCerrarCaja');
    if (!btnCerrar || btnCerrar.dataset.init === '1') return;
    btnCerrar.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    const selectEmpleado = document.querySelector('#cierreEmpleado');
    const selectCaja = document.querySelector('#cierreCaja');
    const selectTurno = document.querySelector('#cierreTurno');
    const inputFecha = document.querySelector('#cierreFecha');
    const inputHora = document.querySelector('#cierreHora');
    const inputTransacciones = document.querySelector('#cierreNumTransacciones');
    const inputEfectivo = document.querySelector('#cierreEfectivo');
    const inputTransferencia = document.querySelector('#cierreTransferencia');
    const inputFondoFinal = document.querySelector('#cierreFondoFinal');

    let operacionActiva = null;

    function fijarHoraCierreActual() {
        const ahora = new Date();
        const hh = String(ahora.getHours()).padStart(2, '0');
        const min = String(ahora.getMinutes()).padStart(2, '0');
        inputHora.value = `${hh}:${min}`;
    }

    function regresarAVistaPrincipal() {
        const navCaja = document.querySelector('.header-nav a[href*="caja" i], .header-nav a[data-vista*="caja" i]');
        if (navCaja) {
            navCaja.click();
        } else {
            cargarDashBoard();
        }
    }

    function opcion(valor, texto, seleccionada) {
        const op = document.createElement('option');
        op.value = valor;
        op.textContent = texto;
        op.selected = !!seleccionada;
        return op;
    }

    fijarHoraCierreActual();

    async function cargarOperacionAbierta() {
        try {
            // Funciona tanto para locatario como para cajero
            const rCtx = await fetch(API + '/api/cajas/contexto', { credentials: 'include' });
            if (rCtx.status === 401) {
                alert('Tu sesión expiró, inicia sesión de nuevo.');
                return;
            }
            if (!rCtx.ok) throw new Error('HTTP ' + rCtx.status);

            const ctx = await rCtx.json();

            selectEmpleado.innerHTML = '';
            selectEmpleado.appendChild(opcion(ctx.idUsuario, ctx.nombre, true));

            if (!ctx.idLocal) {
                alert('No tienes un local registrado.');
                btnCerrar.disabled = true;
                return;
            }

            const idLocal = ctx.idLocal;

            const [rActiva, rCajas, rTurnos] = await Promise.all([
                fetch(`${API}/api/cajas/activa/${idLocal}`, { credentials: 'include' }),
                fetch(`${API}/api/cajas/local/${idLocal}`, { credentials: 'include' }),
                fetch(`${API}/api/cajas/turnos`, { credentials: 'include' })
            ]);

            if (!rActiva.ok) throw new Error('HTTP ' + rActiva.status);
            const dataActiva = await rActiva.json();

            if (dataActiva.abierta === false || !dataActiva.idFichaje) {
                alert('No hay ninguna caja abierta en este momento. Primero realiza la Apertura de Caja.');
                btnCerrar.disabled = true;
                return;
            }

            operacionActiva = dataActiva;

            if (rCajas.ok) {
                const cajas = await rCajas.json();
                selectCaja.innerHTML = '';
                cajas.forEach((c) =>
                    selectCaja.appendChild(opcion(c.idCajaCobro, c.nombre, c.idCajaCobro === operacionActiva.idCaja)));
            }

            if (rTurnos.ok) {
                const turnos = await rTurnos.json();
                selectTurno.innerHTML = '';
                turnos.forEach((t) =>
                    selectTurno.appendChild(opcion(t.idTurno, t.nombre, t.idTurno === operacionActiva.idTurno)));
            }

            const ef = Number(operacionActiva.efectivo ?? 0);
            const tr = Number(operacionActiva.transferencia ?? 0);

            inputFecha.value = operacionActiva.fecha || '';
            inputTransacciones.value = operacionActiva.numTransaccion ?? 0;
            inputEfectivo.value = ef.toFixed(2);
            inputTransferencia.value = tr.toFixed(2);
            inputFondoFinal.value = (ef + tr).toFixed(2);
        } catch (err) {
            console.error('Error cargando cierre de caja:', err);
            btnCerrar.disabled = true;
        }
    }

    btnCerrar.addEventListener('click', async () => {
        if (!operacionActiva) {
            alert('No hay una caja abierta para cerrar.');
            return;
        }

        fijarHoraCierreActual();
        const fondoFinal = parseFloat(inputFondoFinal.value);
        const efectivo = parseFloat(inputEfectivo.value) || 0;
        const transferencia = parseFloat(inputTransferencia.value) || 0;

        if (isNaN(fondoFinal) || fondoFinal < 0) {
            alert('Ingresa un fondo final válido.');
            return;
        }

        if (!confirm('¿Confirmas el cierre de caja de este turno?')) return;

        btnCerrar.disabled = true;
        try {
            const resp = await fetch(`${API}/api/cajas/cerrar`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idFichaje: operacionActiva.idFichaje,
                    horaCierre: inputHora.value,
                    fondoFinal: fondoFinal,
                    numTransaccion: Number(inputTransacciones.value) || 0,
                    efectivo: efectivo,
                    transferencia: transferencia
                })
            });

            if (resp.ok) {
                operacionActiva = null;
                inputTransacciones.value = '0';
                inputEfectivo.value = '0.00';
                inputTransferencia.value = '0.00';
                inputFondoFinal.value = '0.00';
                alert('¡Caja cerrada correctamente!');
                regresarAVistaPrincipal();
            } else {
                const msg = await resp.text();
                alert(msg || ('Error del servidor (' + resp.status + ').'));
                btnCerrar.disabled = false;
            }
        } catch (err) {
            console.error(err);
            alert('No se pudo conectar con el servidor.');
            btnCerrar.disabled = false;
        }
    });

    cargarOperacionAbierta();
}

document.addEventListener('DOMContentLoaded', inicializarCierreCaja);

const observadorCierre = new MutationObserver(() => {
    if (document.querySelector('#btnCerrarCaja')) {
        inicializarCierreCaja();
    }
});
observadorCierre.observe(document.body, { childList: true, subtree: true });