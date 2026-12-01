(function () {
    if (window.__socketLocatarioCargado) return;
    window.__socketLocatarioCargado = true;

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    let cliente = null;
    let idActual = null;
    let detenido = true;
    let timerReconexion = null;
    const enCurso = new Set();

    async function autorizar(idCaja) {
        try {
            const r = await fetch(`${API}/api/cajas/autorizar/${idCaja}`, { method: 'PUT', credentials: 'include' });
            alert(r.ok ? '¡Caja autorizada correctamente!' : (await r.text()) || 'Error al autorizar la caja.');
        } catch (e) {
            console.error('Error al autorizar la caja:', e);
        }
    }

    async function rechazar(idCaja) {
        try {
            await fetch(`${API}/api/cajas/rechazar/${idCaja}`, { method: 'PUT', credentials: 'include' });
        } catch (e) {
            console.error('Error al rechazar la caja:', e);
        }
    }

    window.forzarCierreCajaRemota = async function (idCaja) {
        if (!confirm('¿Cerrar esta caja y desconectar al empleado de su puesto?')) return;
        try {
            const r = await fetch(`${API}/api/cajas/forzar-cierre/${idCaja}`, {
                method: 'PUT',
                credentials: 'include'
            });
            alert(r.ok ? 'Caja cerrada y empleado desconectado.' : (await r.text()) || 'No se pudo cerrar la caja.');
        } catch (e) {
            console.error('Error al forzar cierre de caja:', e);
        }
    };

    async function manejarSolicitud(data) {
        if (!data || enCurso.has(data.idCajaCobro)) return;
        enCurso.add(data.idCajaCobro);
        try {
            const ok = confirm(`Pase de lista: ${data.mensaje}\n¿Deseas autorizar la apertura de esta caja?`);
            if (ok) await autorizar(data.idCajaCobro);
            else await rechazar(data.idCajaCobro);
        } finally {
            enCurso.delete(data.idCajaCobro);
        }
    }

    async function cargarPendientes() {
        try {
            const r = await fetch(`${API}/api/cajas/pendientes`, { credentials: 'include' });
            if (!r.ok) return;
            const lista = await r.json();
            for (const c of lista) {
                await manejarSolicitud({
                    idCajaCobro: c.idCajaCobro,
                    mensaje: `La caja ${c.nombre} solicita pase de lista.`
                });
            }
        } catch (e) {
            console.error('Error consultando solicitudes pendientes:', e);
        }
    }

    function conectar(idLocatario) {
        const socket = new SockJS(API + '/ws-endpoint');
        const c = Stomp.over(socket);
        c.debug = null;
        cliente = c;

        c.connect({}, function () {
            c.subscribe('/topic/locatario/' + idLocatario + '/notificaciones', function (notif) {
                manejarSolicitud(JSON.parse(notif.body));
            });
            cargarPendientes();
        }, function () {
            cliente = null;
            if (!detenido) {
                clearTimeout(timerReconexion);
                timerReconexion = setTimeout(() => conectar(idLocatario), 3000);
            }
        });
    }

    window.iniciarEscuchaLocatario = function (idLocatario) {
        if (!idLocatario) return;
        if (idActual === idLocatario && !detenido) return;
        window.detenerEscuchaLocatario();
        idActual = idLocatario;
        detenido = false;
        conectar(idLocatario);
    };

    window.detenerEscuchaLocatario = function () {
        detenido = true;
        idActual = null;
        clearTimeout(timerReconexion);
        enCurso.clear();
        try {
            if (cliente && cliente.connected) cliente.disconnect();
        } catch (e) { /* ignorar */ }
        cliente = null;
    };

    document.addEventListener('DOMContentLoaded', async () => {
        try {
            const r = await fetch(`${API}/api/locatarios/me`, { credentials: 'include' });
            if (!r.ok) return;
            const me = await r.json();
            if (me.idLocatario) window.iniciarEscuchaLocatario(me.idLocatario);
        } catch (e) { /* sin sesión */ }
    });
})();