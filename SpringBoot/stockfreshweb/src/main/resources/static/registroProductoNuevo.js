function inicializarRegistroProducto() {
    const btn = document.querySelector('#btnRegistrarProducto');
    if (!btn || btn.dataset.init === '1') return;
    btn.dataset.init = '1';

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';

    const nombre = document.querySelector('#nombreProducto');
    const categoria = document.querySelector('#categoriaProducto');
    const precio = document.querySelector('#precioProducto');
    const unidad = document.querySelector('#unidadProducto');
    const stock = document.querySelector('#stockProducto');
    const grid = document.querySelector('#gridIconos');
    const prevNombre = document.querySelector('#previewNombre');
    const prevPrecio = document.querySelector('#previewPrecio');
    const prevIcono = document.querySelector('#previewIcono');

    if (!nombre || !categoria || !precio || !stock || !grid) {
        console.error('Faltan elementos obligatorios en el HTML de Registrar Producto');
        return;
    }

    let idLocal = null; 
    let iconoSeleccionado = null;

    function aNumero(texto) {
        const limpio = String(texto).replace(/[^0-9.]/g, '');
        return limpio === '' ? NaN : parseFloat(limpio);
    }

    // ---------- Vista previa en vivo ----------
    nombre.addEventListener('input', () => {
        if (prevNombre) prevNombre.textContent = nombre.value.trim() || '---';
    });

    precio.addEventListener('input', () => {
        const n = aNumero(precio.value);
        if (prevPrecio) prevPrecio.textContent = '$' + (isNaN(n) ? '0.00' : n.toFixed(2));
    });

    grid.addEventListener('click', (e) => {
        const span = e.target.closest('span[data-icon]');
        if (!span) return;
        grid.querySelectorAll('span').forEach((s) => s.classList.remove('seleccionado'));
        span.classList.add('seleccionado');
        iconoSeleccionado = span.dataset.icon;
        if (prevIcono) prevIcono.textContent = iconoSeleccionado;
    });

    // ---------- Carga inicial ----------
    async function cargarLocal() {
        try {
            const r = await fetch(API + '/api/locatarios/perfil', { credentials: 'include' });
            if (r.status === 401) {
                alert('Tu sesión expiró, inicia sesión de nuevo.');
                return;
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const data = await r.json();
            const locales = data.local || [];
            if (!locales.length) {
                alert('Primero registra un local.');
                return;
            }
            idLocal = locales[0].idLocal;
        } catch (err) {
            console.error(err);
            alert('No se pudo cargar tu local.');
        }
    }

    async function cargarCategorias() {
        try {
            const r = await fetch(API + '/api/categorias', { credentials: 'include' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const lista = await r.json();
            categoria.innerHTML = '<option value="">Selecciona una categoría</option>';
            lista.forEach((c) => {
                const op = document.createElement('option');
                op.value = c.idCategoria;
                op.textContent = c.nombre;
                categoria.appendChild(op);
            });
        } catch (err) {
            console.error('No se pudieron cargar las categorías', err);
        }
    }

    cargarLocal();
    cargarCategorias();

    // ---------- Registrar ----------
    function limpiar() {
        nombre.value = '';
        precio.value = '';
        stock.value = '';
        categoria.value = '';
        if (unidad) unidad.value = '';
        grid.querySelectorAll('span').forEach((s) => s.classList.remove('seleccionado'));
        iconoSeleccionado = null;
        if (prevNombre) prevNombre.textContent = '---';
        if (prevPrecio) prevPrecio.textContent = '$0.00';
        if (prevIcono) prevIcono.textContent = '';
    }

    btn.addEventListener('click', async () => {
        const nombreLimpio = nombre.value.trim();
        const precioNum = aNumero(precio.value);
        const stockNum = aNumero(stock.value);

        if (!nombreLimpio || !categoria.value || !iconoSeleccionado) {
            alert('Completa nombre, categoría e ícono.');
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
        if (idLocal === null) {
            alert('No se encontró tu local. Recarga la página.');
            return;
        }

        btn.disabled = true;
        try {
            const respuesta = await fetch(API + '/api/productos/registroProductoNuevo', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idLocal: idLocal,
                    idCategoria: Number(categoria.value),
                    nombre: nombreLimpio,
                    precio: precioNum,
                    stock: stockNum,
                    icon: iconoSeleccionado
                })
            });

            if (respuesta.ok) {
                alert('¡Producto registrado!');
                limpiar();
            } else {
                const msg = await respuesta.text();
                alert(msg || ('Error del servidor (' + respuesta.status + ').'));
            }
        } catch (err) {
            console.error(err);
            alert('No se pudo conectar con el servidor.');
        } finally {
            btn.disabled = false;
        }
    });
}

document.addEventListener('DOMContentLoaded', inicializarRegistroProducto);