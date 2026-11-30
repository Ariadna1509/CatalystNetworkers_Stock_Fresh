async function cargarLoginCaja() {
    try {
        await cargarVista('InicioSesionCaja.html');
        inicializarFormularioCaja();
    } catch (error) {
        console.error('Error al cargar login de caja:', error);
    }
}

function inicializarFormularioCaja() {
    const form = document.getElementById('form-login-caja');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const usuario = document.getElementById('usuarioCaja').value.trim();
        const contrasena = document.getElementById('inputPasswordCaja').value;
        const errorAlert = document.getElementById('error-caja-alert');

        errorAlert.style.display = 'none';

        try {
            const respuesta = await fetch(API_BASE + '/api/cajas/login-caja', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario, contrasena })
            });

            const data = await respuesta.json();

            if (respuesta.ok) {
                // Ocultar formulario y mostrar pantalla de espera bloqueada
                document.getElementById('form-login-caja').style.display = 'none';
                document.getElementById('waiting-caja-card').style.display = 'block';

                // Conectar al WebSocket para escuchar la autorización
                conectarWebSocketCaja(data.idCajaCobro);
            } else {
                errorAlert.textContent = data.message || 'Credenciales de caja incorrectas';
                errorAlert.style.display = 'block';
            }
        } catch (error) {
            console.error(error);
            errorAlert.textContent = 'No se pudo conectar con el servidor.';
            errorAlert.style.display = 'block';
        }
    });
}

function conectarWebSocketCaja(idCaja) {
    const socket = new SockJS(API_BASE + '/ws-endpoint');
    const stompClient = Stomp.over(socket);
    stompClient.debug = null;

    stompClient.connect({}, function (frame) {
        stompClient.subscribe('/topic/caja/' + idCaja + '/estado', function (response) {
            if (response.body === "APROBADA") {
                alert('¡Caja autorizada con éxito!');
                // Cargar tu vista de apertura de caja existente
                cargarAperturaCaja(); 
            }
        });
    });
}