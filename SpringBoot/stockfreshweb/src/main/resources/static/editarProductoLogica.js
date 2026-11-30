function inicializarEditarProducto() {
    const grid = document.querySelector('#gridProductosEditar');
    const btnGuardar = document.querySelector('#btnGuardarEdicion');
    if (!grid || !btnGuardar || btnGuardar.dataset.init === '1') return;
    btnGuardar.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    const inputBuscar = document.querySelector('#buscarProductoEditar');
    const prevNombre = document.querySelector('#editarPrevNombre');
    const prevPrecio = document.querySelector('#editarPrevPrecio');
    const prevIcono = document.querySelector('#editarPrevIcono');

    const campoNombre = document.querySelector('#editarNombre');
    const campoCategoria = document.querySelector('#editarCategoria');
    const campoPrecio = document.querySelector('#editarPrecio');
    const campoStock = document.querySelector('#editarStock');
    const gridIconos = document.querySelector('#editarGridIconos');

    let todosLosProductos = [];
    let idSeleccionado = null;
    let iconoSeleccionado = '📦';

    // ---------- Vista previa en vivo ----------
    campoNombre.addEventListener('input', () => {
        prevNombre.textContent = campoNombre.value.trim() || '---';
    });

    campoPrecio.addEventListener('input', () => {
        const val = parseFloat(campoPrecio.value);
        prevPrecio.textContent = '$' + (isNaN(val) ? '0.00' : val.toFixed(2));
    });

    gridIconos.addEventListener('click', (e) => {
        const span = e.target.closest('span[data-icon]');
        if (!span) return;
        marcarIcono(span.dataset.icon);
    });

    function marcarIcono(icono) {
        iconoSeleccionado = icono || '📦';
        prevIcono.textContent = iconoSeleccionado;
        gridIconos.querySelectorAll('span[data-icon]').forEach((s) => {
            s.classList.toggle('seleccionado', s.dataset.icon === iconoSeleccionado);
        });
    }

    // ---------- Carga de categorías y productos ----------
    async function cargarCategorias() {
        try {
            const r = await fetch(API + '/api/categorias', { credentials: 'include' });
            if (!r.ok) return;
            const lista = await r.json();
            campoCategoria.innerHTML = '<option value="">Selecciona una categoría</option>';
            lista.forEach((c) => {
                const op = document.createElement('option');
                op.value = c.idCategoria;
                op.textContent = c.nombre;
                campoCategoria.appendChild(op);
            });
        } catch (err) {
            console.error('Error cargando categorías:', err);
        }
    }

    async function cargarProductos(idMantenerSeleccion = null) {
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
                grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:#666;">Primero registra un local.</p>';
                return;
            }

            const idLocal = locales[0].idLocal;
            const rProd = await fetch(`${API}/api/productos/local/${idLocal}`, { credentials: 'include' });
            if (!rProd.ok) throw new Error('HTTP ' + rProd.status);

            todosLosProductos = await rProd.json();
            renderizarGrid(todosLosProductos);

            if (todosLosProductos.length > 0) {
                const objetivo = todosLosProductos.find((p) => p.idProducto === idMantenerSeleccion) || todosLosProductos[0];
                seleccionarProducto(objetivo);
            }
        } catch (err) {
            console.error(err);
            grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:#666;">No se pudieron cargar los productos.</p>';
        }
    }

    function renderizarGrid(lista) {
        if (!lista.length) {
            grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:#666;">No hay productos registrados.</p>';
            return;
        }

        grid.innerHTML = lista.map((p) => `
            <div class="tarjeta-miniatura ${p.idProducto === idSeleccionado ? 'activa' : ''}" data-id="${p.idProducto}">
                <h4>${p.nombre}</h4>
                <p>$${Number(p.precio ?? 0).toFixed(2)}</p>
                <div class="icono-miniatura">${p.icon || '📦'}</div>
            </div>
        `).join('');
    }

    function seleccionarProducto(p) {
        idSeleccionado = p.idProducto;

        grid.querySelectorAll('.tarjeta-miniatura').forEach((card) => {
            card.classList.toggle('activa', Number(card.dataset.id) === idSeleccionado);
        });

        campoNombre.value = p.nombre;
        campoCategoria.value = p.idCategoria ?? '';
        campoPrecio.value = Number(p.precio ?? 0).toFixed(2);
        campoStock.value = Number(p.stock ?? 0);

        prevNombre.textContent = p.nombre;
        prevPrecio.textContent = '$' + Number(p.precio ?? 0).toFixed(2);
        marcarIcono(p.icon || '📦');
    }

    grid.addEventListener('click', (e) => {
        const card = e.target.closest('.tarjeta-miniatura');
        if (!card) return;
        const prod = todosLosProductos.find((item) => item.idProducto === Number(card.dataset.id));
        if (prod) seleccionarProducto(prod);
    });

    if (inputBuscar) {
        inputBuscar.addEventListener('input', () => {
            const termino = inputBuscar.value.trim().toLowerCase();
            const filtrados = todosLosProductos.filter((p) =>
                p.nombre.toLowerCase().includes(termino)
            );
            renderizarGrid(filtrados);
        });
    }

    // ---------- Guardar cambios (PUT) ----------
    btnGuardar.addEventListener('click', async () => {
        if (idSeleccionado === null) {
            alert('Selecciona primero un producto para editar.');
            return;
        }

        const nombreLimpio = campoNombre.value.trim();
        const precioNum = parseFloat(campoPrecio.value);
        const stockNum = parseFloat(campoStock.value);

        if (!nombreLimpio || !campoCategoria.value) {
            alert('Completa el nombre y la categoría del producto.');
            return;
        }
        if (isNaN(precioNum) || precioNum <= 0) {
            alert('El precio debe ser mayor a 0.');
            return;
        }
        if (isNaN(stockNum) || stockNum < 0) {
            alert('El stock debe ser 0 o mayor.');
            return;
        }

        btnGuardar.disabled = true;
        try {
            const resp = await fetch(`${API}/api/productos/${idSeleccionado}`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idCategoria: Number(campoCategoria.value),
                    nombre: nombreLimpio,
                    precio: precioNum,
                    stock: stockNum,
                    icon: iconoSeleccionado
                })
            });

            if (resp.ok) {
                alert('¡Cambios guardados!');
                await cargarProductos(idSeleccionado);
            } else {
                const msg = await resp.text();
                alert(msg || ('Error del servidor (' + resp.status + ').'));
            }
        } catch (err) {
            console.error(err);
            alert('No se pudo conectar con el servidor.');
        } finally {
            btnGuardar.disabled = false;
        }
    });

    cargarCategorias().then(() => cargarProductos());
}

document.addEventListener('DOMContentLoaded', inicializarEditarProducto);

const observadorEditar = new MutationObserver(() => {
    if (document.querySelector('#gridProductosEditar')) {
        inicializarEditarProducto();
    }
});
observadorEditar.observe(document.body, { childList: true, subtree: true });