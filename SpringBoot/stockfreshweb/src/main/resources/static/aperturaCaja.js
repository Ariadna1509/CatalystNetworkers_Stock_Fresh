function inicializarAperturaCaja() {
    const btnAperturar = document.querySelector('#btnAperturarCaja');
    if (!btnAperturar || btnAperturar.dataset.init === '1') return;
    btnAperturar.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    const inputFondo = document.querySelector('#aperturaFondoInicial');
    const inputFecha = document.querySelector('#aperturaFecha');
    const inputHora = document.querySelector('#aperturaHora');
    const selectEmpleado = document.querySelector('#aperturaEmpleado');
    const selectCaja = document.querySelector('#aperturaCaja');
    const selectTurno = document.querySelector('#aperturaTurno');

    let idLocal = null;

    function fijarFechaHoraActual() {
        const ahora = new Date();
        const yyyy = ahora.getFullYear();
        const mm = String(ahora.getMonth() + 1).padStart(2, '0');
        const dd = String(ahora.getDate()).padStart(2, '0');
        const hh = String(ahora.getHours()).padStart(2, '0');
        const min = String(ahora.getMinutes()).padStart(2, '0');

        inputFecha.value = `${yyyy}-${mm}-${dd}`;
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

    fijarFechaHoraActual();

    async function cargarDatosIniciales() {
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
            const opEmp = document.createElement('option');
            opEmp.value = ctx.idUsuario;
            opEmp.textContent = ctx.nombre;
            opEmp.selected = true;
            selectEmpleado.appendChild(opEmp);

            if (!ctx.idLocal) {
                alert('Primero registra un local en tu perfil.');
                btnAperturar.disabled = true;
                return;
            }
            idLocal = ctx.idLocal;

            const [rCajas, rTurnos] = await Promise.all([
                fetch(`${API}/api/cajas/local/${idLocal}`, { credentials: 'include' }),
                fetch(`${API}/api/cajas/turnos`, { credentials: 'include' })
            ]);

            if (rCajas.ok) {
                const cajas = await rCajas.json();
                selectCaja.innerHTML = '<option value="" disabled selected>Selecciona una Caja</option>';
                cajas.forEach((c) => {
                    const op = document.createElement('option');
                    op.value = c.idCajaCobro;
                    op.textContent = `${c.nombre} (${c.status})`;
                    selectCaja.appendChild(op);
                });
                if (cajas.length === 1) selectCaja.value = cajas[0].idCajaCobro;
                if (ctx.idCajaCobro) {          // cajero: solo puede abrir su caja
                    selectCaja.value = ctx.idCajaCobro;
                    selectCaja.disabled = true;
                }
            }

            if (rTurnos.ok) {
                const turnos = await rTurnos.json();
                selectTurno.innerHTML = '<option value="" disabled selected>Selecciona un Turno</option>';
                turnos.forEach((t) => {
                    const op = document.createElement('option');
                    op.value = t.idTurno;
                    op.textContent = t.nombre;
                    selectTurno.appendChild(op);
                });
            }
        } catch (err) {
            console.error('Error cargando datos de apertura:', err);
        }
    }

    btnAperturar.addEventListener('click', async () => {
        fijarFechaHoraActual();
        const fondo = parseFloat(inputFondo.value);

        if (isNaN(fondo) || fondo < 0) {
            alert('Ingresa un fondo inicial válido.');
            return;
        }
        if (!selectCaja.value || !selectTurno.value) {
            alert('Selecciona la caja y el turno para aperturar.');
            return;
        }

        btnAperturar.disabled = true;
        try {
            const resp = await fetch(`${API}/api/cajas/aperturar`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idLocal: idLocal,
                    idCaja: Number(selectCaja.value),
                    idTurno: Number(selectTurno.value),
                    fondoInicial: fondo,
                    fecha: inputFecha.value,
                    horaApertura: inputHora.value
                })
            });

            if (resp.ok) {
                inputFondo.value = '0.00';
                selectTurno.value = '';
                alert('¡Caja aperturada! Ya puedes registrar ventas.');
                regresarAVistaPrincipal();
            } else {
                const msg = await resp.text();
                alert(msg || ('Error del servidor (' + resp.status + ').'));
                btnAperturar.disabled = false;
            }
        } catch (err) {
            console.error(err);
            alert('No se pudo conectar con el servidor.');
            btnAperturar.disabled = false;
        }
    });

    cargarDatosIniciales();
}

document.addEventListener('DOMContentLoaded', inicializarAperturaCaja);

const observadorApertura = new MutationObserver(() => {
    if (document.querySelector('#btnAperturarCaja')) {
        inicializarAperturaCaja();
    }
});
observadorApertura.observe(document.body, { childList: true, subtree: true });