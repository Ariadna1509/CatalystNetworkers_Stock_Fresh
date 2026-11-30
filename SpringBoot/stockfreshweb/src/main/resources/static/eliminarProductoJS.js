function inicializarEliminarProducto() {
    const lista = document.querySelector('#listaProductosEliminar');
    const btnEliminar = document.querySelector('#btnEliminarProducto');
    if (!lista || !btnEliminar || btnEliminar.dataset.init === '1') return;
    btnEliminar.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    let idLocal = null;
    let idSeleccionado = null;

    lista.addEventListener('click', (e) => {
        const tarjeta = e.target.closest('.tarjeta-item-eliminar');
        if (!tarjeta) return;

        lista.querySelectorAll('.tarjeta-item-eliminar').forEach((item) => {
            item.classList.remove('seleccionada');
        });
        tarjeta.classList.add('seleccionada');
        idSeleccionado = Number(tarjeta.dataset.id);
    });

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
                lista.innerHTML = '<p style="text-align:center; color:#666;">Primero registra un local.</p>';
                return;
            }
            idLocal = locales[0].idLocal;

            const rProd = await fetch(`${API}/api/productos/local/${idLocal}`, { credentials: 'include' });
            if (!rProd.ok) throw new Error('HTTP ' + rProd.status);

            const productos = await rProd.json();
            renderizarLista(productos);
        } catch (err) {
            console.error(err);
            lista.innerHTML = '<p style="text-align:center; color:#666;">No se pudieron cargar los productos.</p>';
        }
    }

    function renderizarLista(productos) {
        idSeleccionado = null;
        if (!productos.length) {
            lista.innerHTML = '<p style="text-align:center; color:#666;">No tienes productos registrados.</p>';
            return;
        } 

        lista.innerHTML = productos.map((p) => {
            const precio = Number(p.precio ?? 0).toFixed(2);
            const stock = Number(p.stock ?? 0);
            const unidad = p.unidadMedida || 'pz';

            return `
                <div class="tarjeta-item-eliminar" data-id="${p.idProducto}">
                    <span class="icono-producto-emoji">${p.icon || '📦'}</span>
                    <div class="info-prod-detalles">
                        <span class="lbl-info"><strong>Nombre:</strong> ${p.nombre}</span>
                        <span class="lbl-info"><strong>U/medida:</strong> ${unidad}</span>
                    </div>
                    <div class="info-prod-detalles">
                        <span class="lbl-info"><strong>Precio:</strong> $${precio}</span>
                        <span class="lbl-info"><strong>Stock:</strong> ${stock}</span>
                    </div>
                </div>
            `;
        }).join('');
    }

    btnEliminar.addEventListener('click', async () => {
        if (idSeleccionado === null) {
            alert('Selecciona primero el producto que deseas eliminar.');
            return;
        }

        if (!confirm('¿Seguro que deseas eliminar este producto?')) return;

        btnEliminar.disabled = true;
        try {
            const resp = await fetch(`${API}/api/productos/${idSeleccionado}`, {
                method: 'DELETE',
                credentials: 'include'
            });

            if (resp.ok) {
                alert('¡Producto eliminado!');
                await cargarProductos();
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

    cargarProductos();
}

document.addEventListener('DOMContentLoaded', inicializarEliminarProducto);

const observadorEliminar = new MutationObserver(() => {
    if (document.querySelector('#listaProductosEliminar')) {
        inicializarEliminarProducto();
    }
});
observadorEliminar.observe(document.body, { childList: true, subtree: true });