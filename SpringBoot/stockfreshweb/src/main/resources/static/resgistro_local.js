document.addEventListener('submit', async function (e) {
    if (e.target.id !== 'ResgistroLocal') {
        return;
    }

    e.preventDefault();

    const idLocatarioSaved =
        window.idLocatarioActual ||
        sessionStorage.getItem('idLocatarioActual') ||
        localStorage.getItem('idLocatario');

    const inputNombre = document.getElementById("nombreLocal");
    const inputCorreo = document.getElementById("correoLoc");
    const inputNum = document.getElementById("numLoc");

    if (!inputNombre || !inputCorreo || !inputNum) {
        return;
    }

    if (!idLocatarioSaved) {
        alert('No se encontró el ID del locatario. Inicia sesión o regístrate de nuevo.');
        return;
    }

    const data = {
        idLocatario: idLocatarioSaved.trim(),
        nombre: inputNombre.value.trim(),
        correoElectronico: inputCorreo.value.trim(),
        numeroTelefono: inputNum.value.trim()
    };

    try {
        const answer = await fetch('/api/locatarios/registroLocal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data)
        });

        if (answer.ok) {
            alert('¡Bienvenido, ' + data.nombre + '!');
            if (typeof cargarPerfil === 'function') {
                console.log("Cargando perfil...");
                setTimeout(() => {
                    actualizarNav(true);
                    cargarPerfil();
                }, 300);
            }
        } else {
            const mensajeError = await answer.text();
            alert('Error (' + answer.status + '): ' + mensajeError);
        }
    } catch (err) {
        console.error("Error en Fetch:", err);
        alert('No se pudo conectar al backend.');
    }
});
