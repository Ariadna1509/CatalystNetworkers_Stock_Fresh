        /*
        //Posicion Inicial ojos (centro exacto de los ojos)
        const caja = eye.getBoundingClientRect(); //dimenciones exactas de los ojos
        const cx = caja.left + caja.width / 2; // Coordenadas exactas desde la izquierda del navegador más la mitas del ancho del ojo (osea donde va la pupila)
        const cy = caja.top + caja.height / 2; // Más de los mismo...

        //Puntero (vector) calcular distancias 
        const vx = e.clientX - cx; //e.ClientX/Y coordenadas del mouse X(x2 - x1) (distancia en x)
        const vy = e.clientY - cy; // Y(y2 -y1) (distancia en y)
        //Pitagorazo =>
        const dist = Math.hypot(vx, vy) || 1; // "|| 1" evita divisiones entre 0, en caso de que el mouse este en el ojo, osea distancia = 0 duh...

        const fuerza = Math.min(dist / 140, 1); //Definimos que tanto se puede mover con 
        //respenco a la distacnia que calculamos del ojo al mouse, nunca mayor a "1"
        const x = (vx / dist) * fuerza * 10; //normaliza la dirección (vector unitario) vector / |vector|
        const y = (vy / dist) * fuerza * 10; // el diez es solo para limitar el movimiento de la pupila a 10px es decir su radio.

        eye.querySelector('.pupil').style.transform =
            `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`; //Modificamos el CSS (por defaoult las pupilas ya estan centradas: transform: translate(-50%, -50%);)
            //solo cambiamos los valores de x & y 
    }); */
let figureAbort = null;

function inicializarFigura() {
    const figuras = document.querySelectorAll('.figure_1');
    if (!figuras.length) return;

    if (figureAbort) figureAbort.abort();
    figureAbort = new AbortController();
    const { signal } = figureAbort;

    const id = document.querySelector('#idLocatario');
    const password = document.querySelector('#inputPassword');

    const estado = { foco: null, flash: null };
    let mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    function limitar(n, min, max) {
        return Math.max(min, Math.min(max, n));
    }

    function focuss() {
        if (estado.flash === 'error') return { fijo: [0, 0.9] };
        if (estado.flash === 'ok') return { fijo: [0, -0.8] };
        if (estado.foco === 'password') return { fijo: [-1, -0.3] };
        if (estado.foco === 'id') {
            const r = id.getBoundingClientRect();
            return {
                x: r.left + limitar(14 + id.value.length * 8.5, 14, r.width - 10),
                y: r.top + r.height / 2,
            };
        }
        return { x: mouse.x, y: mouse.y };
    }

    function actualizar() {
        const t = focuss();

        figuras.forEach((figure) => {
            const f = figure.getBoundingClientRect();
            const dx = t.fijo
                ? t.fijo[0]
                : limitar((t.x - (f.left + f.width / 2)) / (window.innerWidth / 2), -1, 1);
            figure.style.transform = `skewX(${-dx * 3}deg)`;

            figure.querySelectorAll('.eye').forEach((eye) => {
                let px, py;
                if (t.fijo) {
                    [px, py] = t.fijo;
                } else {
                    const c = eye.getBoundingClientRect();
                    const vx = t.x - (c.left + c.width / 2);
                    const vy = t.y - (c.top + c.height / 2);
                    const dist = Math.hypot(vx, vy) || 1;
                    const fuerza = Math.min(dist / 140, 1);
                    px = (vx / dist) * fuerza;
                    py = (vy / dist) * fuerza;
                }

                const radio = eye.offsetWidth * 0.28;
                eye.firstElementChild.style.transform =
                    `translate(calc(-50% + ${px * radio}px), calc(-50% + ${py * radio}px))`;
            });
        });
    }

    function reaccionar(tipo, clases, ms) {
        estado.flash = tipo;
        figuras.forEach((f) => f.classList.add(...clases));
        actualizar();

        setTimeout(() => {
            estado.flash = null;
            figuras.forEach((f) => f.classList.remove(...clases));
            actualizar();
        }, ms);
    }

    document.addEventListener('mousemove', (e) => {
        mouse = { x: e.clientX, y: e.clientY };
        actualizar();
    }, { signal });

    if (id) {
        id.addEventListener('focus', () => { estado.foco = 'id'; actualizar(); });
        id.addEventListener('input', actualizar);
        id.addEventListener('blur', () => { estado.foco = null; actualizar(); });
    }

    if (password) {
        password.addEventListener('focus', () => { estado.foco = 'password'; actualizar(); });
        password.addEventListener('blur', () => { estado.foco = null; actualizar(); });
    }

    const radiosRol = document.querySelectorAll('input[name="rolLogin"]');
    radiosRol.forEach((radio) => {
        radio.addEventListener('change', (e) => {
            if (id) {
                if (e.target.value === 'empleado') {
                    id.placeholder = 'Usuario de Caja (ej. caja_local_1)';
                } else if (e.target.value === 'admin') {
                    id.placeholder = 'Usuario de Administrador';
                } else {
                    id.placeholder = 'ID de Locatario';
                }
                id.value = '';
            }
            if (password) password.value = '';
            const alertaError = document.querySelector('#error-caja-alert');
            if (alertaError) alertaError.style.display = 'none';
            actualizar();
        });
    });

    const form = document.querySelector('#form');
    if (form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
            const idClean = id.value.trim();
            const passwordClean = password.value;
            const radioSeleccionado = document.querySelector('input[name="rolLogin"]:checked');
            const rolSeleccionado = radioSeleccionado ? radioSeleccionado.value : 'locatario';
            const alertaError = document.querySelector('#error-caja-alert');
            if (alertaError) alertaError.style.display = 'none';

            let urlEndpoint = API + '/api/locatarios/login';
            let payload = { idLocatario: idClean, contrasena: passwordClean };

            if (rolSeleccionado === 'empleado') {
                urlEndpoint = API + '/api/cajas/login-caja';
                payload = { usuario: idClean, contrasena: passwordClean };
            } else if (rolSeleccionado === 'admin') {
                urlEndpoint = API + '/api/auth/admin/login';
                payload = { usuario: idClean, contrasena: passwordClean };
            }

            try {
                const respuesta = await fetch(urlEndpoint, {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (respuesta.ok) {
                    reaccionar('ok', ['salta', 'feliz'], 1600);
                    const data = await respuesta.json();

                    if (rolSeleccionado === 'empleado') {
                        form.style.display = 'none';
                        const waitingCard = document.querySelector('#waiting-caja-card');
                        if (waitingCard) waitingCard.style.display = 'block';
                        conectarWebSocketCaja(data.idCajaCobro);
                    } else if (rolSeleccionado === 'admin') {
                        setTimeout(async () => {
                            if (typeof verificarSesion === 'function') await verificarSesion();
                            if (typeof cargarDashBoard === 'function') cargarDashBoard();
                        }, 500);
                    } else {
                        setTimeout(async () => {
                            if (typeof iniciarEscuchaLocatario === 'function') {
                                iniciarEscuchaLocatario(data.idLocatario);
                            }
                            if (typeof verificarSesion === 'function') await verificarSesion();
                            if (typeof cargarDashBoard === 'function') cargarDashBoard();
                        }, 500);
                    }
                } else if (respuesta.status === 401) {
                    reaccionar('error', ['sacudir', 'tiste'], 1200);
                    const msg = await respuesta.text();
                    if (alertaError && msg) {
                        alertaError.textContent = msg;
                        alertaError.style.display = 'block';
                    }
                } else if (respuesta.status === 429) {
                    const msg = await respuesta.text();
                    if (alertaError) {
                        alertaError.textContent = msg;
                        alertaError.style.display = 'block';
                    } else {
                        alert(msg);
                    }
                } else {
                    alert('Error del servidor (' + respuesta.status + ').');
                }
            } catch (error) {
                console.error(error);
                alert('No se pudo conectar con el servidor.');
            }
        });
    }

    const look = document.querySelector('#ver');
    if (look && password) {
        look.addEventListener('click', () => {
            const visible = password.type === 'text';
            password.type = visible ? 'password' : 'text';
            look.textContent = visible ? 'Ver' : 'Ocultar';
            figuras.forEach((f) => f.classList.toggle('timido', !visible));
        });
    }

    (function parpadear() {
        if (!document.body.contains(figuras[0])) return;
        setTimeout(() => {
            const f = figuras[Math.floor(Math.random() * figuras.length)];
            f.classList.add('parpadea');
            setTimeout(() => f.classList.remove('parpadea'), 140);
            parpadear();
        }, 2200 + Math.random() * 3000);
    })();

    actualizar();
}

// ---------------------------------------------------------------------
// WebSocket permanente de la terminal de caja:
// escucha APROBADA, RECHAZADA y BOTADA (cierre forzado por locatario)
// ---------------------------------------------------------------------
let stompCaja = null;
let timerReconexionCaja = null;
let idCajaEscuchando = null;

function desconectarWebSocketCaja() {
    idCajaEscuchando = null;
    clearTimeout(timerReconexionCaja);
    try {
        if (stompCaja && stompCaja.connected) stompCaja.disconnect();
    } catch (e) { /* ignorar */ }
    stompCaja = null;
}

function conectarWebSocketCaja(idCaja) {
    if (!idCaja) return;
    if (idCajaEscuchando === idCaja && stompCaja && stompCaja.connected) return;

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    desconectarWebSocketCaja();
    idCajaEscuchando = idCaja;

    let aprobada = false;
    let expulsada = false;

    async function alAprobar() {
        if (aprobada) return;
        aprobada = true;
        // NO desconectamos el socket: queda escuchando por si el locatario cierra esta caja
        alert('¡Caja autorizada por el locatario!');
        if (typeof verificarSesion === 'function') await verificarSesion();
        if (typeof cargarAperturaCaja === 'function') {
            cargarAperturaCaja();
        } else {
            window.location.reload();
        }
    }

    function alRechazar() {
        if (expulsada) return;
        expulsada = true;
        desconectarWebSocketCaja();
        alert('El locatario rechazó la solicitud de la caja.');
        const form = document.querySelector('#form');
        const waitingCard = document.querySelector('#waiting-caja-card');
        if (waitingCard) waitingCard.style.display = 'none';
        if (form) form.style.display = '';
    }

    async function alBotar() {
        if (expulsada) return;
        expulsada = true;
        desconectarWebSocketCaja();
        alert('⚠️ El locatario ha cerrado esta caja y has sido desconectado de tu puesto.');
        try {
            await fetch(`${API}/api/cajas/logout-caja`, { method: 'POST', credentials: 'include' });
        } catch (e) { /* ignorar */ }
        if (typeof actualizarNav === 'function') actualizarNav(false, null);
        if (typeof cargarMain === 'function') cargarMain();
        else window.location.href = 'index.html';
    }

    async function consultarEstado() {
        try {
            const r = await fetch(`${API}/api/cajas/estado/${idCaja}`, { credentials: 'include' });
            if (r.status === 401 || r.status === 403) {
                alBotar();
                return;
            }
            if (!r.ok) return;
            const data = await r.json();
            if (data.estado === 'CONECTADA') alAprobar();
            else if (data.estado === 'DESCONECTADA') {
                if (aprobada) alBotar();
                else alRechazar();
            }
        } catch (e) {
            console.error('Error consultando estado de la caja:', e);
        }
    }

    const socket = new SockJS(API + '/ws-endpoint');
    const cliente = Stomp.over(socket);
    cliente.debug = null;
    stompCaja = cliente;

    cliente.connect({}, function () {
        cliente.subscribe('/topic/caja/' + idCaja + '/estado', function (response) {
            if (response.body === 'APROBADA') alAprobar();
            else if (response.body === 'RECHAZADA') alRechazar();
            else if (response.body === 'BOTADA') alBotar();
        });
        consultarEstado();
    }, function () {
        if (!expulsada && idCajaEscuchando === idCaja) {
            timerReconexionCaja = setTimeout(() => conectarWebSocketCaja(idCaja), 3000);
        }
    });
}

document.addEventListener('DOMContentLoaded', inicializarFigura);