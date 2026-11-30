function inicializarAlertas() {
    const lista = document.querySelector('#listaNotificacionesAlertas');
    const btnEliminar = document.querySelector('#btnEliminarNotificaciones');
    if (!lista || !btnEliminar || btnEliminar.dataset.init === '1') return;
    btnEliminar.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    let idLocal = null;

    // Selección múltiple al hacer clic en cualquier notificación
    lista.addEventListener('click', (e) => {
        const item = e.target.closest('.item-producto-alertas');
        if (!item) return;
        item.classList.toggle('seleccionada');
    });

    function formatearFechaHora(isoString) {
        if (!isoString) return { fecha: '00 / 00 / 0000', hora: '00:00' };
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return { fecha: '00 / 00 / 0000', hora: '00:00' };

        const dia = String(d.getDate()).padStart(2, '0');
        const mes = String(d.getMonth() + 1).padStart(2, '0');
        const anio = d.getFullYear();
        const hrs = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return { fecha: `${dia} / ${mes} / ${anio}`, hora: `${hrs}:${min}` };
    }

    async function cargarNotificaciones() {
        try {
            const rPerfil = await fetch(API + '/api/locatarios/perfil', { credentials: 'include' });
            if (rPerfil.status === 401) {
                alert('Tu sesión expiró, inicia sesión de nuevo.');
                return;
            }
            if (!rPerfil.ok) throw new Error('HTTP ' + rPerfil.status);

            const dataPerfil = await rPerfil.json();
            const locales = dataPerfil.local || [];
            if (!locales.length) {
                lista.innerHTML = '<p style="text-align:center; color:#666;">Primero registra un local.</p>';
                return;
            }
            idLocal = locales[0].idLocal;

            const rNotif = await fetch(`${API}/api/notificaciones/local/${idLocal}`, { credentials: 'include' });
            if (!rNotif.ok) throw new Error('HTTP ' + rNotif.status);

            const notificaciones = await rNotif.json();
            renderizarLista(notificaciones);
        } catch (err) {
            console.error(err);
            lista.innerHTML = '<p style="text-align:center; color:#666;">No se pudieron cargar las notificaciones.</p>';
        }
    }

    function renderizarLista(notificaciones) {
        if (!notificaciones.length) {
            lista.innerHTML = '<p style="text-align:center; color:#666;">No tienes alertas pendientes. ¡Todo tu stock está al día!</p>';
            return;
        }

        lista.innerHTML = notificaciones.map((n, index) => {
            const fondo = index % 3 === 1 ? 'bg-celeste' : (index % 3 === 2 ? 'bg-rosa' : '');
            const { fecha, hora } = formatearFechaHora(n.fechaHora);

            // Extrae el primer emoji del mensaje si viene al inicio, o usa ⚠️
            const matchEmoji = n.mensaje.match(/^(\p{Extended_Pictographic})/u);
            const icono = matchEmoji ? matchEmoji[1] : '⚠️';
            const textoLimpio = matchEmoji ? n.mensaje.slice(matchEmoji[0].length).trim() : n.mensaje;

            return `
                <div class="item-producto-alertas" data-id="${n.idNotificacion}">
                    <div class="icono-prod-alertas ${fondo}">${icono}</div>
                    <div class="texto-alerta">
                        <span>${textoLimpio}</span>
                    </div>
                    <div class="fecha-alerta">
                        <span>${fecha}</span>
                        <span>${hora}</span>
                    </div>
                </div>
            `;
        }).join('');
    }

    btnEliminar.addEventListener('click', async () => {
        const seleccionadas = Array.from(lista.querySelectorAll('.item-producto-alertas.seleccionada'));
        if (!seleccionadas.length) {
            alert('Selecciona al menos una notificación para eliminar.');
            return;
        }

        const ids = seleccionadas.map((el) => Number(el.dataset.id));

        btnEliminar.disabled = true;
        try {
            const resp = await fetch(`${API}/api/notificaciones/lote`, {
                method: 'DELETE',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ids)
            });

            if (resp.ok) {
                await cargarNotificaciones();
            } else {
                const msg = await resp.text();
                alert(msg || ('Error del servidor (' + resp.status + ').'));
            }
        } catch (err) {
            console.error(err);
            alert('No se pudo conectar con el servidor.');
        } finally {
            btnEliminar.disabled = false;
        }
    });

    cargarNotificaciones();
}

document.addEventListener('DOMContentLoaded', inicializarAlertas);

const observadorAlertas = new MutationObserver(() => {
    if (document.querySelector('#listaNotificacionesAlertas')) {
        inicializarAlertas();
    }
});
observadorAlertas.observe(document.body, { childList: true, subtree: true });