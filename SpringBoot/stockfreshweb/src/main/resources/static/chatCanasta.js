(() => {
    if (window.__chatCanastaCargado) return;
    window.__chatCanastaCargado = true;

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    let stompSoporte = null;
    let rolChat = null;
    let idLocatarioChat = null;
    let chatAbierto = false;
    let noLeidos = 0;
    const conversacionesAdmin = new Map(); // idLocatario -> { nombreLocatario, mensajes: [] }
    let mensajesLocatario = [];

    function escapar(str) {
        return String(str || '').replace(/[&<>"']/g, (m) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    function actualizarBadge() {
        const badge = document.getElementById('canastaBadge');
        if (!badge) return;
        if (noLeidos > 0 && !chatAbierto) {
            badge.textContent = noLeidos;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }

    function renderMensajes() {
        const cont = document.getElementById('chatCanastaMensajes');
        if (!cont) return;

        let lista = [];
        if (rolChat === 'Locatario') {
            lista = mensajesLocatario;
        } else if (rolChat === 'Administrador') {
            const sel = document.getElementById('selectLocatarioChat');
            const idSel = sel ? sel.value : null;
            if (idSel && conversacionesAdmin.has(idSel)) {
                lista = conversacionesAdmin.get(idSel).mensajes;
            }
        }

        if (!lista.length) {
            cont.innerHTML = `<div style="text-align:center;color:#777;font-size:13px;margin:auto;">
                ${rolChat === 'Administrador'
                    ? 'Aún no hay mensajes de locatarios.'
                    : '¡Hola! Escribe aquí para chatear con el Administrador.'}
            </div>`;
            return;
        }

        cont.innerHTML = lista.map((m) => {
            const esMio = m.remitenteRol === rolChat;
            return `
                <div class="chat-msg ${esMio ? 'propio' : 'ajeno'}">
                    <div>${escapar(m.texto)}</div>
                    <span class="chat-msg-meta">${escapar(m.remitenteNombre)} · ${escapar(m.hora)}</span>
                </div>
            `;
        }).join('');
        cont.scrollTop = cont.scrollHeight;
    }

    function actualizarSelectorAdmin() {
        const sel = document.getElementById('selectLocatarioChat');
        if (!sel) return;
        const previo = sel.value;
        const opciones = Array.from(conversacionesAdmin.entries()).map(([id, data]) =>
            `<option value="${escapar(id)}">${escapar(data.nombreLocatario)} (${escapar(id)})</option>`
        );
        sel.innerHTML = opciones.length
            ? opciones.join('')
            : '<option value="">Sin conversaciones activas</option>';
        if (previo && conversacionesAdmin.has(previo)) sel.value = previo;
    }

    async function cargarHistorial() {
        try {
            const r = await fetch(`${API}/api/soporte/historial`, { credentials: 'include' });
            if (!r.ok) return;
            const data = await r.json();
            if (rolChat === 'Locatario') {
                idLocatarioChat = data.idLocatario;
                mensajesLocatario = data.mensajes || [];
            } else if (rolChat === 'Administrador' && data.conversaciones) {
                conversacionesAdmin.clear();
                Object.values(data.conversaciones).forEach((conv) => {
                    conversacionesAdmin.set(conv.idLocatario, {
                        nombreLocatario: conv.nombreLocatario || conv.idLocatario,
                        mensajes: conv.mensajes || []
                    });
                });
                actualizarSelectorAdmin();
            }
            renderMensajes();
        } catch (e) {
            console.error('Error cargando historial de chat:', e);
        }
    }

    function recibirMensaje(msg) {
        if (!msg) return;
        if (rolChat === 'Locatario') {
            mensajesLocatario.push(msg);
        } else if (rolChat === 'Administrador') {
            if (!conversacionesAdmin.has(msg.idLocatario)) {
                conversacionesAdmin.set(msg.idLocatario, {
                    nombreLocatario: msg.nombreLocatario || msg.idLocatario,
                    mensajes: []
                });
                actualizarSelectorAdmin();
            }
            conversacionesAdmin.get(msg.idLocatario).mensajes.push(msg);
        }

        if (msg.remitenteRol !== rolChat && !chatAbierto) {
            noLeidos++;
            actualizarBadge();
            const globo = document.getElementById('globoCanasta');
            if (globo) {
                globo.textContent = `💬 ${msg.remitenteNombre}: ${msg.texto}`;
                globo.style.display = 'block';
            }
        }
        renderMensajes();
    }

    function conectarSocketSoporte() {
        desconectarSocketSoporte();
        if (typeof SockJS === 'undefined' || typeof Stomp === 'undefined') return;

        const socket = new SockJS(API + '/ws-endpoint');
        const c = Stomp.over(socket);
        c.debug = null;
        stompSoporte = c;

        c.connect({}, function () {
            if (rolChat === 'Locatario' && idLocatarioChat) {
                c.subscribe('/topic/soporte/' + idLocatarioChat, (frame) => {
                    recibirMensaje(JSON.parse(frame.body));
                });
            } else if (rolChat === 'Administrador') {
                c.subscribe('/topic/admin/soporte', (frame) => {
                    recibirMensaje(JSON.parse(frame.body));
                });
            }
        });
    }

    function desconectarSocketSoporte() {
        try {
            if (stompSoporte && stompSoporte.connected) stompSoporte.disconnect();
        } catch (e) { /* ignorar */ }
        stompSoporte = null;
    }

    window.iniciarChatCanasta = async function (datosSesion) {
        const contenedor = document.getElementById('canastaMascota');
        if (!contenedor) return;

        if (!datosSesion || (datosSesion.rol !== 'Locatario' && datosSesion.rol !== 'Administrador')) {
            contenedor.style.display = 'none';
            desconectarSocketSoporte();
            rolChat = null;
            return;
        }

        rolChat = datosSesion.rol;
        idLocatarioChat = datosSesion.idLocatario || null;
        contenedor.style.display = 'flex';

        const titulo = document.getElementById('chatCanastaTitulo');
        const boxAdmin = document.getElementById('chatAdminSelector');
        const globo = document.getElementById('globoCanasta');

        if (rolChat === 'Administrador') {
            if (titulo) titulo.textContent = 'Chat con Locatarios';
            if (boxAdmin) boxAdmin.style.display = 'block';
            if (globo) globo.textContent = '¡Hola Admin! Haz clic para ver mensajes.';
        } else {
            if (titulo) titulo.textContent = 'Chat con Administrador';
            if (boxAdmin) boxAdmin.style.display = 'none';
            if (globo) globo.textContent = '¿Necesitas ayuda? ¡Chatea con el Admin!';
        }

        await cargarHistorial();
        conectarSocketSoporte();
    };

    window.detenerChatCanasta = function () {
        desconectarSocketSoporte();
        rolChat = null;
        idLocatarioChat = null;
        chatAbierto = false;
        noLeidos = 0;
        const contenedor = document.getElementById('canastaMascota');
        const ventana = document.getElementById('chatCanastaVentana');
        if (ventana) ventana.style.display = 'none';
        if (contenedor) contenedor.style.display = 'none';
    };

    document.addEventListener('DOMContentLoaded', () => {
        const btnCanasta = document.getElementById('botonCanasta');
        const globo = document.getElementById('globoCanasta');
        const ventana = document.getElementById('chatCanastaVentana');
        const btnCerrar = document.getElementById('btnCerrarChatCanasta');
        const form = document.getElementById('formChatCanasta');
        const input = document.getElementById('inputChatCanasta');
        const selAdmin = document.getElementById('selectLocatarioChat');

        function toggleChat() {
            if (!ventana) return;
            chatAbierto = ventana.style.display === 'none';
            ventana.style.display = chatAbierto ? 'flex' : 'none';
            if (chatAbierto) {
                noLeidos = 0;
                actualizarBadge();
                if (globo) globo.style.display = 'none';
                renderMensajes();
                if (input) input.focus();
            }
        }

        if (btnCanasta) btnCanasta.addEventListener('click', toggleChat);
        if (globo) globo.addEventListener('click', toggleChat);
        if (btnCerrar) btnCerrar.addEventListener('click', toggleChat);
        if (selAdmin) selAdmin.addEventListener('change', renderMensajes);

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const texto = input ? input.value.trim() : '';
                if (!texto) return;

                const idDestino = (rolChat === 'Administrador' && selAdmin) ? selAdmin.value : null;
                if (rolChat === 'Administrador' && !idDestino) {
                    alert('Selecciona primero un locatario para responder.');
                    return;
                }

                input.value = '';
                try {
                    const r = await fetch(`${API}/api/soporte/enviar`, {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ idLocatarioDestino: idDestino, texto })
                    });
                    if (!r.ok) {
                        alert((await r.text()) || 'No se pudo enviar el mensaje.');
                    }
                } catch (err) {
                    console.error('Error enviando mensaje:', err);
                }
            });
        }
    });
})();