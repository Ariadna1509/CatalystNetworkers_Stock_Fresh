function inicializarConsultarProducto() {
    const grid = document.querySelector('#gridProductosConsulta');
    if (!grid || grid.dataset.init === '1') return;
    grid.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    const inputBuscar = document.querySelector('#buscarProductoConsulta');
    const prevNombre = document.querySelector('#consultaPrevNombre');
    const prevPrecio = document.querySelector('#consultaPrevPrecio');
    const prevIcono = document.querySelector('#consultaPrevIcono');

    const campoNombre = document.querySelector('#consultaNombre');
    const campoCategoria = document.querySelector('#consultaCategoria');
    const campoPrecio = document.querySelector('#consultaPrecio');
    const campoUnidad = document.querySelector('#consultaUnidad');
    const campoStock = document.querySelector('#consultaStock');
    const campoProveedor = document.querySelector('#consultaProveedor');

    let todosLosProductos = [];

    async function cargarCategorias() {
        try {
            const r = await fetch(API + '/api/categorias', { credentials: 'include' });
            if (!r.ok) return;
            const lista = await r.json();
            campoCategoria.innerHTML = '<option value="">Sin categoría</option>';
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

    async function cargarProductos() {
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

            // Seleccionar automáticamente el primer producto si existe
            if (todosLosProductos.length > 0) {
                mostrarDetalle(todosLosProductos[0]);
                const primera = grid.querySelector('.tarjeta-miniatura');
                if (primera) primera.classList.add('activa');
            }
        } catch (err) {
            console.error(err);
            grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:#666;">No se pudieron cargar los productos.</p>';
        }
    }

    function renderizarGrid(lista) {
        if (!lista.length) {
            grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:#666;">No hay productos para mostrar.</p>';
            return;
        }

        grid.innerHTML = lista.map((p) => `
            <div class="tarjeta-miniatura" data-id="${p.idProducto}">
                <h4>${p.nombre}</h4>
                <p>$${Number(p.precio ?? 0).toFixed(2)}</p>
                <div class="icono-miniatura">${p.icon || '📦'}</div>
            </div>
        `).join('');
    }

    function mostrarDetalle(p) {
        const precioFmt = '$' + Number(p.precio ?? 0).toFixed(2);
        prevNombre.textContent = p.nombre;
        prevPrecio.textContent = precioFmt;
        prevIcono.textContent = p.icon || '📦';

        campoNombre.value = p.nombre;
        campoCategoria.value = p.idCategoria ?? '';
        campoPrecio.value = '$ ' + Number(p.precio ?? 0).toFixed(2);
        campoUnidad.value = p.unidadMedida || 'pz';
        campoStock.value = Number(p.stock ?? 0);
        campoProveedor.value = p.proveedor || 'General';
    }

    // Clic en miniatura
    grid.addEventListener('click', (e) => {
        const card = e.target.closest('.tarjeta-miniatura');
        if (!card) return;

        grid.querySelectorAll('.tarjeta-miniatura').forEach((c) => c.classList.remove('activa'));
        card.classList.add('activa');

        const id = Number(card.dataset.id);
        const prod = todosLosProductos.find((item) => item.idProducto === id);
        if (prod) mostrarDetalle(prod);
    });

    // Filtro de búsqueda en vivo
    if (inputBuscar) {
        inputBuscar.addEventListener('input', () => {
            const termino = inputBuscar.value.trim().toLowerCase();
            const filtrados = todosLosProductos.filter((p) =>
                p.nombre.toLowerCase().includes(termino)
            );
            renderizarGrid(filtrados);
        });
    }

    // Cargar primero categorías para que el <select> ya tenga opciones al seleccionar el 1er producto
    cargarCategorias().then(cargarProductos);
}

document.addEventListener('DOMContentLoaded', inicializarConsultarProducto);

const observadorConsulta = new MutationObserver(() => {
    if (document.querySelector('#gridProductosConsulta')) {
        inicializarConsultarProducto();
    }
});
observadorConsulta.observe(document.body, { childList: true, subtree: true });