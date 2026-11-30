(() => {
    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    async function inicializarPerfil() {
        const inpNomLoc = document.querySelector('#nomLoc');
        const btnCerrarSesion = document.querySelector('#btnCerrarSesion');
        if (!inpNomLoc || !btnCerrarSesion || btnCerrarSesion.dataset.init === '1') return;
        btnCerrarSesion.dataset.init = '1';

        const inpIdLoc = document.querySelector('#idLoc');
        const inpCorreoLoc = document.querySelector('#correoLoc');
        const inpTelLoc = document.querySelector('#telLoc');
        const inpPassLoc = document.querySelector('#passLoc');

        const bloqueLocalDatos = document.querySelector('#localConDatos');
        const bloqueLocalVacio = document.querySelector('#localSinDatos');
        const inpNomLocal = document.querySelector('#nomLocal');
        const inpCorreoLocal = document.querySelector('#correoLocal');
        const inpTelLocal = document.querySelector('#telLocal');

        const btnEditarPerfil = document.querySelector('#btnEditarPerfil');
        const btnGuardarPerfil = document.querySelector('#btnGuardarPerfil');
        const btnEliminarCuenta = document.querySelector('#btnEliminarCuenta');

        const btnEditarLocal = document.querySelector('#btnEditarLocal');
        const btnGuardarLocal = document.querySelector('#btnGuardarLocal');
        const btnEliminarLocal = document.querySelector('#btnEliminarLocal');

        let idLocalActual = null;

        function setBloqueo(inputs, botonGuardar, bloquear) {
            inputs.forEach((el) => {
                if (!el) return;
                if (bloquear) el.setAttribute('readonly', 'true');
                else el.removeAttribute('readonly');
            });
            if (botonGuardar) botonGuardar.disabled = bloquear;
        }

        // ---------- 1. Cargar Perfil y Local ----------
        async function cargarDatos() {
            try {
                const r = await fetch(`${API}/api/locatarios/perfil`, { credentials: 'include' });
                if (!r.ok) return;

                const data = await r.json();
                const loc = data.locatario;
                const locales = data.local || [];

                if (loc) {
                    inpNomLoc.value = loc.nombre || '';
                    inpIdLoc.value = loc.idLocatario || '';
                    inpCorreoLoc.value = loc.correoElectronico || '';
                    inpTelLoc.value = loc.numeroCelular || '';
                }

                if (locales.length > 0) {
                    const local = locales[0];
                    idLocalActual = local.idLocal;
                    if (bloqueLocalDatos) bloqueLocalDatos.style.display = 'block';
                    if (bloqueLocalVacio) bloqueLocalVacio.style.display = 'none';

                    inpNomLocal.value = local.nombre || '';
                    inpCorreoLocal.value = local.correoElectronico || '';
                    inpTelLocal.value = local.numeroTelefono || '';
                } else {
                    idLocalActual = null;
                    if (bloqueLocalDatos) bloqueLocalDatos.style.display = 'none';
                    if (bloqueLocalVacio) bloqueLocalVacio.style.display = 'flex';
                }
            } catch (err) {
                console.error('Error cargando perfil:', err);
            }
        }

        // ---------- 2. Candados de Edición (Perfil y Local) ----------
        const camposPerfil = [inpNomLoc, inpCorreoLoc, inpTelLoc, inpPassLoc];
        if (btnEditarPerfil) {
            btnEditarPerfil.addEventListener('click', () => {
                const estaBloqueado = inpNomLoc.hasAttribute('readonly');
                setBloqueo(camposPerfil, btnGuardarPerfil, !estaBloqueado);
                if (estaBloqueado) inpNomLoc.focus();
            });
        }

        const camposLocal = [inpNomLocal, inpCorreoLocal, inpTelLocal];
        if (btnEditarLocal) {
            btnEditarLocal.addEventListener('click', () => {
                const estaBloqueado = inpNomLocal.hasAttribute('readonly');
                setBloqueo(camposLocal, btnGuardarLocal, !estaBloqueado);
                if (estaBloqueado) inpNomLocal.focus();
            });
        }

        // ---------- 3. Guardar Cambios de Perfil ----------
        if (btnGuardarPerfil) {
            btnGuardarPerfil.addEventListener('click', async () => {
                const body = {
                    nombre: inpNomLoc.value.trim(),
                    correoElectronico: inpCorreoLoc.value.trim(),
                    numeroCelular: inpTelLoc.value.trim()
                };
                if (inpPassLoc.value.trim()) {
                    body.contrasena = inpPassLoc.value.trim();
                }

                btnGuardarPerfil.disabled = true;
                try {
                    const resp = await fetch(`${API}/api/locatarios/actualizar`, {
                        method: 'PUT',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(body)
                    });

                    if (resp.ok) {
                        inpPassLoc.value = '';
                        setBloqueo(camposPerfil, btnGuardarPerfil, true);
                        alert('¡Datos de perfil actualizados!');
                    } else {
                        alert((await resp.text()) || 'No se pudo actualizar el perfil.');
                        btnGuardarPerfil.disabled = false;
                    }
                } catch (err) {
                    console.error(err);
                    btnGuardarPerfil.disabled = false;
                }
            });
        }

        // ---------- 4. Guardar Cambios de Local ----------
        if (btnGuardarLocal) {
            btnGuardarLocal.addEventListener('click', async () => {
                if (!idLocalActual) return;
                btnGuardarLocal.disabled = true;
                try {
                    const resp = await fetch(`${API}/api/locatarios/locales/${idLocalActual}`, {
                        method: 'PUT',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            nombre: inpNomLocal.value.trim(),
                            correoElectronico: inpCorreoLocal.value.trim(),
                            numeroTelefono: inpTelLocal.value.trim()
                        })
                    });

                    if (resp.ok) {
                        setBloqueo(camposLocal, btnGuardarLocal, true);
                        alert('¡Datos del local actualizados!');
                    } else {
                        alert((await resp.text()) || 'No se pudo actualizar el local.');
                        btnGuardarLocal.disabled = false;
                    }
                } catch (err) {
                    console.error(err);
                    btnGuardarLocal.disabled = false;
                }
            });
        }

        // ---------- 5. Eliminar Local y Eliminar Cuenta ----------
        if (btnEliminarLocal) {
            if (btnEliminarLocal) {
    btnEliminarLocal.addEventListener('click', async () => {
        if (!idLocalActual) return;
        if (!confirm('¿Seguro que deseas eliminar tu local?')) return;
        const resp = await fetch(`${API}/api/locatarios/locales/${idLocalActual}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        if (resp.ok) {
            alert('Local eliminado.');
            await cargarDatos();
        } else {
            alert((await resp.text()) || 'No se pudo eliminar el local.');
        }
    });
}
        }

        if (btnEliminarCuenta) {
            btnEliminarCuenta.addEventListener('click', async () => {
                if (!confirm('¿Seguro que deseas eliminar tu cuenta definitivamente?')) return;
                const resp = await fetch(`${API}/api/locatarios/eliminar`, {
                    method: 'DELETE',
                    credentials: 'include'
                });
                if (resp.ok) {
                    alert('Cuenta eliminada.');
                    window.location.href = 'index.html';
                } else {
                    alert((await resp.text()) || 'No se pudo eliminar la cuenta.');
                }
            });
        }

        // ---------- 6. Cerrar Sesión ----------
        btnCerrarSesion.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await fetch(`${API}/api/locatarios/logout`, {
                    method: 'POST',
                    credentials: 'include'
                });
            } catch (err) {
                console.error(err);
            }
            window.location.href = 'index.html';
        });

        cargarDatos();
    }

    document.addEventListener('DOMContentLoaded', inicializarPerfil);
    new MutationObserver(inicializarPerfil).observe(document.body, { childList: true, subtree: true });
})();