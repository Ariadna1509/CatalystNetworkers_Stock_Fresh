(() => {
    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    const NOMBRES_PAGO = { 1: 'Efectivo', 2: 'Tarjeta', 3: 'Transferencia' };
    let ventaEnEdicion = null;
    let stompProductos = null;

    function desconectarSocketProductos() {
        try {
            if (stompProductos && stompProductos.connected) stompProductos.disconnect();
        } catch (e) { /* ignorar */ }
        stompProductos = null;
    }

    function regresarMenuVentas() {
        desconectarSocketProductos();
        const navVentas = document.querySelector('.header-nav a[href*="venta" i], .header-nav a[data-vista*="venta" i], #ventasInfo');
        if (navVentas) {
            navVentas.click();
        } else {
            cargarDashBoard();
        }
    }

    async function obtenerContextoVenta() {
        const r = await fetch(API + '/api/cajas/contexto', { credentials: 'include' });
        if (r.status === 401) {
            alert('Tu sesión expiró, inicia sesión de nuevo.');
            return null;
        }
        if (!r.ok) return null;
        return await r.json();
    }

    // =========================================================
    // 1. REGISTRAR VENTA (con actualización en tiempo real)
    // =========================================================
    async function initRegistrarVenta() {
        const grid = document.querySelector('#gridProductosVenta');
        const btnVender = document.querySelector('#btnRealizarVenta');
        if (!grid || !btnVender || btnVender.dataset.init === '1') return;
        btnVender.dataset.init = '1';

        const inputBuscar = document.querySelector('#buscarProdVenta');
        const inputSubtotal = document.querySelector('#ventaSubtotal');
        const checkImpuestos = document.querySelector('#ventaImpuestos');
        const inputTotal = document.querySelector('#ventaTotal');
        const inputRecibido = document.querySelector('#ventaRecibido');
        const inputCambio = document.querySelector('#ventaCambio');
        const selectCaja = document.querySelector('#ventaCajaTurno');

        let productos = [];
        const carrito = new Map();

        const ctx = await obtenerContextoVenta();
        if (!ctx || !ctx.idLocal) return;
        const idLocal = ctx.idLocal;

        function renderGrid(lista) {
            if (!lista.length) {
                grid.innerHTML = '<p style="grid-column:1/-1; color:#666;">No hay productos en inventario.</p>';
                return;
            }
            grid.innerHTML = lista.map((p) => {
                const cant = carrito.get(p.idProducto) || 0;
                return `
                    <div class="prod-item-card ${cant > 0 ? 'en-carrito' : ''}" data-id="${p.idProducto}">
                        <div class="prod-info">
                            <span class="prod-name">${p.nombre}</span>
                            <span class="prod-price">$${Number(p.precio).toFixed(2)}</span>
                            <span class="prod-stock-tag">Stock: ${Number(p.stock)}</span>
                        </div>
                        <div class="prod-img">${p.icon || '📦'}</div>
                        <div class="counter-box">
                            <button type="button" class="cnt-btn" data-delta="-1">−</button>
                            <input type="text" class="cnt-input" value="${cant}" readonly>
                            <button type="button" class="cnt-btn" data-delta="1">+</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function recalcularTotales() {
            let sub = 0;
            carrito.forEach((cant, idProd) => {
                const p = productos.find((item) => item.idProducto === idProd);
                if (p) sub += Number(p.precio) * cant;
            });

            const total = checkImpuestos.checked ? sub * 1.16 : sub;
            const recibido = parseFloat(inputRecibido.value) || 0;
            const cambio = Math.max(0, recibido - total);

            inputSubtotal.value = '$ ' + sub.toFixed(2);
            inputTotal.value = '$ ' + total.toFixed(2);
            inputCambio.value = '$ ' + cambio.toFixed(2);
            return total;
        }

        async function recargarProductosEnVivo() {
            try {
                const rProd = await fetch(`${API}/api/productos/local/${idLocal}`, { credentials: 'include' });
                if (!rProd.ok) return;
                productos = await rProd.json();
                // Ajustar carrito si algún producto fue eliminado o redujo stock
                carrito.forEach((cant, idProd) => {
                    const p = productos.find((item) => item.idProducto === idProd);
                    if (!p || Number(p.stock) <= 0) carrito.delete(idProd);
                    else if (cant > Number(p.stock)) carrito.set(idProd, Number(p.stock));
                });
                const q = inputBuscar.value.trim().toLowerCase();
                renderGrid(q ? productos.filter((p) => p.nombre.toLowerCase().includes(q)) : productos);
                recalcularTotales();
            } catch (e) {
                console.error('Error sincronizando productos en vivo:', e);
            }
        }

        const [rActiva] = await Promise.all([
            fetch(`${API}/api/cajas/activa/${idLocal}`, { credentials: 'include' }),
            recargarProductosEnVivo()
        ]);

        if (rActiva.ok) {
            const act = await rActiva.json();
            if (act.abierta === false || !act.idFichaje) {
                selectCaja.innerHTML = '<option value="">⚠️ Caja cerrada (abre caja primero)</option>';
                btnVender.disabled = true;
            } else {
                selectCaja.innerHTML = `<option value="${act.idFichaje}" selected>Caja #${act.idCaja} - Turno #${act.idTurno} (Abierta)</option>`;
            }
        }

        // Suscripción WebSocket: si el locatario agrega o edita productos, aparecen al instante en Caja
        desconectarSocketProductos();
        if (typeof SockJS !== 'undefined' && typeof Stomp !== 'undefined') {
            const socket = new SockJS(API + '/ws-endpoint');
            const c = Stomp.over(socket);
            c.debug = null;
            stompProductos = c;
            c.connect({}, function () {
                c.subscribe('/topic/local/' + idLocal + '/productos', function () {
                    recargarProductosEnVivo();
                });
            });
        }

        grid.addEventListener('click', (e) => {
            const btn = e.target.closest('.cnt-btn');
            if (!btn) return;
            const card = btn.closest('.prod-item-card');
            const idProd = Number(card.dataset.id);
            const prod = productos.find((p) => p.idProducto === idProd);
            if (!prod) return;

            const delta = Number(btn.dataset.delta);
            const actual = carrito.get(idProd) || 0;
            const siguiente = actual + delta;

            if (siguiente < 0) return;
            if (siguiente > Number(prod.stock)) {
                alert(`Solo hay ${prod.stock} disponibles de ${prod.nombre}.`);
                return;
            }

            if (siguiente === 0) carrito.delete(idProd);
            else carrito.set(idProd, siguiente);

            card.querySelector('.cnt-input').value = siguiente;
            card.classList.toggle('en-carrito', siguiente > 0);
            recalcularTotales();
        });

        inputBuscar.addEventListener('input', () => {
            const q = inputBuscar.value.trim().toLowerCase();
            renderGrid(productos.filter((p) => p.nombre.toLowerCase().includes(q)));
        });

        checkImpuestos.addEventListener('change', recalcularTotales);
        inputRecibido.addEventListener('input', recalcularTotales);

        btnVender.addEventListener('click', async () => {
            if (carrito.size === 0) {
                alert('Selecciona al menos un producto.');
                return;
            }
            const total = recalcularTotales();
            const tipoPago = Number(document.querySelector('input[name="pagoVenta"]:checked')?.value || 1);
            const recibido = parseFloat(inputRecibido.value) || 0;

            if (tipoPago === 1 && recibido > 0 && recibido < total) {
                alert('El dinero recibido es menor al total.');
                return;
            }

            const items = Array.from(carrito.entries()).map(([idProducto, cantidad]) => ({
                idProducto,
                cantidad
            }));

            btnVender.disabled = true;
            try {
                const resp = await fetch(`${API}/api/ventas`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        idLocal,
                        idTipoPago: tipoPago,
                        conImpuestos: checkImpuestos.checked,
                        items
                    })
                });

                if (resp.ok) {
                    carrito.clear();
                    inputRecibido.value = '';
                    alert('¡Venta registrada!');
                    regresarMenuVentas();
                } else {
                    alert((await resp.text()) || 'Error al registrar la venta.');
                    btnVender.disabled = false;
                }
            } catch (err) {
                console.error(err);
                alert('Error de conexión con el servidor.');
                btnVender.disabled = false;
            }
        });
    }

    // =========================================================
    // 2. VER VENTAS Y LISTA PARA MODIFICAR
    // =========================================================
    async function initListasVentas() {
        const contVer = document.querySelector('#listaVerVentas');
        const contMod = document.querySelector('#listaModificarVentas');
        const target = contVer || contMod;
        if (!target || target.dataset.init === '1') return;
        target.dataset.init = '1';

        const esModificar = Boolean(contMod);
        const ctx = await obtenerContextoVenta();
        if (!ctx || !ctx.idLocal) return;

        const r = await fetch(`${API}/api/ventas/local/${ctx.idLocal}`, { credentials: 'include' });
        if (!r.ok) return;
        const ventas = await r.json();

        if (!ventas.length) {
            target.innerHTML = '<p style="text-align:center; color:#666;">Aún no hay ventas registradas.</p>';
            return;
        }

        target.innerHTML = ventas.map((v) => {
            const listaProds = (v.items || []).map((it) =>
                `<div>${it.icon} <strong>${it.nombre}</strong> × ${it.cantidad} — $${Number(it.subtotal).toFixed(2)}</div>`
            ).join('');

            return `
                <div class="${esModificar ? 'venta-modificar-box' : 'venta-detalle-box'}">
                    <div class="detalle-col-left">
                        <span class="detalle-text"><strong>No. Venta:</strong> #${String(v.idVenta).padStart(5, '0')}</span>
                        <span class="detalle-text"><strong>Caja:</strong> ${v.cajaNombre}</span>
                        <div class="productos-seccion">
                            <span class="detalle-text"><strong>Productos:</strong></span>
                            <div class="productos-scroll-box">${listaProds}</div>
                        </div>
                    </div>
                    <div class="detalle-divider"></div>
                    <div class="detalle-col-right">
                        <span class="detalle-text"><strong>Fecha:</strong> ${v.fecha} (${v.hora.slice(0, 5)})</span>
                        <span class="detalle-text"><strong>Método de Pago:</strong> ${NOMBRES_PAGO[v.idTipoPago] || 'Efectivo'}</span>
                        <span class="detalle-text"><strong>Total:</strong> $${Number(v.montoTotal).toFixed(2)}</span>
                        ${esModificar ? `<button type="button" class="btn-editar-icon" data-id="${v.idVenta}">✏️ Editar</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        if (esModificar) {
            contMod.addEventListener('click', (e) => {
                const btn = e.target.closest('.btn-editar-icon');
                if (!btn) return;
                ventaEnEdicion = ventas.find((item) => item.idVenta === Number(btn.dataset.id));
                if (typeof cargarVista === 'function') {
                    cargarVista('ModificarVenta.html');
                }
            });
        }
    }

    // =========================================================
    // 3. MODIFICAR VENTA
    // =========================================================
    async function initEditarVenta() {
        const grid = document.querySelector('#gridProductosEditarVenta');
        const btnGuardar = document.querySelector('#btnGuardarCambioVenta');
        if (!grid || !btnGuardar || btnGuardar.dataset.init === '1') return;
        btnGuardar.dataset.init = '1';

        if (!ventaEnEdicion) {
            alert('Selecciona primero una venta desde la lista.');
            regresarMenuVentas();
            return;
        }

        const inputBuscar = document.querySelector('#buscarProdEditarVenta');
        const inputSubtotal = document.querySelector('#editVentaSubtotal');
        const checkImpuestos = document.querySelector('#editVentaImpuestos');
        const inputTotal = document.querySelector('#editVentaTotal');
        const inputRecibido = document.querySelector('#editVentaRecibido');
        const inputCambio = document.querySelector('#editVentaCambio');

        document.querySelector('#editVentaFolio').value = '#' + String(ventaEnEdicion.idVenta).padStart(5, '0');
        document.querySelector('#editVentaCajaTurno').value = ventaEnEdicion.cajaNombre;
        document.querySelector('#editVentaCliente').value = 'Público general';

        const radioPago = document.querySelector(`input[name="pagoEditVenta"][value="${ventaEnEdicion.idTipoPago}"]`);
        if (radioPago) radioPago.checked = true;

        const ctx = await obtenerContextoVenta();
        if (!ctx || !ctx.idLocal) return;
        const idLocal = ctx.idLocal;

        const rProd = await fetch(`${API}/api/productos/local/${idLocal}`, { credentials: 'include' });
        const productos = rProd.ok ? await rProd.json() : [];

        const carrito = new Map();
        (ventaEnEdicion.items || []).forEach((it) => {
            carrito.set(it.idProducto, Number(it.cantidad));
        });

        function renderGrid(lista) {
            grid.innerHTML = lista.map((p) => {
                const cant = carrito.get(p.idProducto) || 0;
                return `
                    <div class="prod-item-card ${cant > 0 ? 'en-carrito' : ''}" data-id="${p.idProducto}">
                        <div class="prod-info">
                            <span class="prod-name">${p.nombre}</span>
                            <span class="prod-price">$${Number(p.precio).toFixed(2)}</span>
                        </div>
                        <div class="prod-img">${p.icon || '📦'}</div>
                        <div class="counter-box">
                            <button type="button" class="cnt-btn" data-delta="-1">−</button>
                            <input type="text" class="cnt-input" value="${cant}" readonly>
                            <button type="button" class="cnt-btn" data-delta="1">+</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function recalcular() {
            let sub = 0;
            carrito.forEach((cant, idProd) => {
                const p = productos.find((item) => item.idProducto === idProd);
                if (p) sub += Number(p.precio) * cant;
            });
            const total = checkImpuestos.checked ? sub * 1.16 : sub;
            const rec = parseFloat(inputRecibido.value) || 0;
            inputSubtotal.value = '$ ' + sub.toFixed(2);
            inputTotal.value = '$ ' + total.toFixed(2);
            inputCambio.value = '$ ' + Math.max(0, rec - total).toFixed(2);
        }

        renderGrid(productos);
        recalcular();

        grid.addEventListener('click', (e) => {
            const btn = e.target.closest('.cnt-btn');
            if (!btn) return;
            const card = btn.closest('.prod-item-card');
            const idProd = Number(card.dataset.id);
            const actual = carrito.get(idProd) || 0;
            const siguiente = Math.max(0, actual + Number(btn.dataset.delta));

            if (siguiente === 0) carrito.delete(idProd);
            else carrito.set(idProd, siguiente);

            card.querySelector('.cnt-input').value = siguiente;
            card.classList.toggle('en-carrito', siguiente > 0);
            recalcular();
        });

        inputBuscar.addEventListener('input', () => {
            const q = inputBuscar.value.trim().toLowerCase();
            renderGrid(productos.filter((p) => p.nombre.toLowerCase().includes(q)));
        });
        checkImpuestos.addEventListener('change', recalcular);
        inputRecibido.addEventListener('input', recalcular);

        btnGuardar.addEventListener('click', async () => {
            if (carrito.size === 0) {
                alert('La venta debe tener al menos un producto.');
                return;
            }
            const tipoPago = Number(document.querySelector('input[name="pagoEditVenta"]:checked')?.value || 1);
            const items = Array.from(carrito.entries()).map(([idProducto, cantidad]) => ({ idProducto, cantidad }));

            btnGuardar.disabled = true;
            try {
                const resp = await fetch(`${API}/api/ventas/${ventaEnEdicion.idVenta}`, {
                    method: 'PUT',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        idLocal,
                        idTipoPago: tipoPago,
                        conImpuestos: checkImpuestos.checked,
                        items
                    })
                });
                if (resp.ok) {
                    ventaEnEdicion = null;
                    alert('¡Venta actualizada!');
                    regresarMenuVentas();
                } else {
                    alert((await resp.text()) || 'Error al actualizar la venta.');
                    btnGuardar.disabled = false;
                }
            } catch (err) {
                console.error(err);
                btnGuardar.disabled = false;
            }
        });
    }

    // =========================================================
    // 4. ELIMINAR VENTA
    // =========================================================
    async function initEliminarVenta() {
        const lista = document.querySelector('#listaEliminarVentas');
        const btnEliminar = document.querySelector('#btnEliminarVenta');
        if (!lista || !btnEliminar || btnEliminar.dataset.init === '1') return;
        btnEliminar.dataset.init = '1';

        let idSeleccionado = null;
        const ctx = await obtenerContextoVenta();
        if (!ctx || !ctx.idLocal) return;

        async function cargar() {
            idSeleccionado = null;
            const r = await fetch(`${API}/api/ventas/local/${ctx.idLocal}`, { credentials: 'include' });
            if (!r.ok) return;
            const ventas = await r.json();

            if (!ventas.length) {
                lista.innerHTML = '<p style="text-align:center; color:#666;">No hay ventas registradas para eliminar.</p>';
                return;
            }

            lista.innerHTML = ventas.map((v) => {
                const resumen = (v.items || []).map((i) => `${i.icon} ${i.nombre} (×${i.cantidad})`).join(' · ');
                return `
                    <div class="venta-row-item" data-id="${v.idVenta}">
                        <div class="venta-row-top">
                            <span class="venta-folio-badge">Venta #${String(v.idVenta).padStart(5, '0')}</span>
                            <span class="venta-pago-badge">${NOMBRES_PAGO[v.idTipoPago] || 'Efectivo'}</span>
                        </div>
                        <div class="venta-row-middle">${resumen || 'Sin detalle'}</div>
                        <div class="venta-row-bottom">
                            <span><strong>Fecha:</strong> ${v.fecha} · ${v.hora.slice(0, 5)}</span>
                            <span class="venta-total-highlight">$${Number(v.montoTotal).toFixed(2)}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }

        lista.addEventListener('click', (e) => {
            const item = e.target.closest('.venta-row-item');
            if (!item) return;
            lista.querySelectorAll('.venta-row-item').forEach((el) => el.classList.remove('seleccionada'));
            item.classList.add('seleccionada');
            idSeleccionado = Number(item.dataset.id);
        });

        btnEliminar.addEventListener('click', async () => {
            if (!idSeleccionado) {
                alert('Selecciona primero la venta que deseas eliminar.');
                return;
            }
            if (!confirm('¿Eliminar esta venta? El stock de los productos se restaurará al inventario.')) return;

            btnEliminar.disabled = true;
            try {
                const resp = await fetch(`${API}/api/ventas/${idSeleccionado}`, {
                    method: 'DELETE',
                    credentials: 'include'
                });
                if (resp.ok) {
                    alert('¡Venta eliminada y stock restaurado!');
                    regresarMenuVentas();
                } else {
                    alert((await resp.text()) || 'No se pudo eliminar la venta.');
                    btnEliminar.disabled = false;
                }
            } catch (err) {
                console.error(err);
                btnEliminar.disabled = false;
            }
        });

        cargar();
    }

    function observarVistasVentas() {
        if (!document.querySelector('#gridProductosVenta') && stompProductos) {
            desconectarSocketProductos();
        }
        initRegistrarVenta();
        initListasVentas();
        initEditarVenta();
        initEliminarVenta();
    }

    document.addEventListener('DOMContentLoaded', observarVistasVentas);
    new MutationObserver(observarVistasVentas).observe(document.body, { childList: true, subtree: true });
})();