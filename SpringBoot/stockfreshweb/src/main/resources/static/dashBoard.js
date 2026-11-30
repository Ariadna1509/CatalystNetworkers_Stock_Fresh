(() => {
    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    const METODOS_PAGO = { 1: 'Efectivo', 2: 'Tarjeta', 3: 'Transferencia' };

    function fechaLocalISO(date = new Date()) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function escapar(texto) {
        return String(texto ?? '').replace(/[&<>"']/g, (c) =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    async function inicializarDashboard() {
        const contDash = document.querySelector('.dash');
        if (!contDash || contDash.dataset.init === '1') return;
        contDash.dataset.init = '1';

        const kpiVentas = document.querySelector('#kpiVentas');
        const kpiVentasNota = document.querySelector('#kpiVentasNota');
        const kpiCaja = document.querySelector('#kpiCaja');
        const kpiCajaNota = document.querySelector('#kpiCajaNota');
        const kpiStock = document.querySelector('#kpiStock');
        const kpiStockNota = document.querySelector('#kpiStockNota');
        const kpiTransacciones = document.querySelector('#kpiTransacciones');

        const chartSemana = document.querySelector('#dashChartSemana');
        const listaStockBajo = document.querySelector('#dashStockBajoList');
        const tbodyVentas = document.querySelector('#dashUltimasVentasBody');

        try {
            // 1. Locatario y local en sesión
            const rPerfil = await fetch(`${API}/api/locatarios/perfil`, { credentials: 'include' });
            if (!rPerfil.ok) {
                delete contDash.dataset.init;   // permitir reintento si falló
                return;
            }

            const perfil = await rPerfil.json();
            const locatarioInfo = perfil.locatario;
            const locales = perfil.local || [];

            // El WebSocket se mantiene en socketLocatario.js; aquí solo se asegura que esté activo
            if (locatarioInfo && locatarioInfo.idLocatario && typeof iniciarEscuchaLocatario === 'function') {
                iniciarEscuchaLocatario(locatarioInfo.idLocatario);
            }

            if (!locales.length) return;
            const idLocal = locales[0].idLocal;

            // 2. Ventas, caja activa e inventario en paralelo
            const [rVentas, rCaja, rProductos] = await Promise.all([
                fetch(`${API}/api/ventas/local/${idLocal}`, { credentials: 'include' }),
                fetch(`${API}/api/cajas/activa/${idLocal}`, { credentials: 'include' }),
                fetch(`${API}/api/productos/local/${idLocal}`, { credentials: 'include' })
            ]);

            const ventas = rVentas.ok ? await rVentas.json() : [];
            const caja = rCaja.ok ? await rCaja.json() : { abierta: false };
            const productos = rProductos.ok ? await rProductos.json() : [];

            const hoyStr = fechaLocalISO();

            // ---------- A) KPI VENTAS DE HOY Y TRANSACCIONES ----------
            const ventasHoy = ventas.filter((v) => v.fecha === hoyStr);
            const totalHoy = ventasHoy.reduce((acc, v) => acc + Number(v.montoTotal || 0), 0);

            if (kpiVentas) kpiVentas.textContent = `$ ${totalHoy.toFixed(2)}`;
            if (kpiVentasNota) kpiVentasNota.textContent = `${ventasHoy.length} venta(s) hoy`;
            if (kpiTransacciones) kpiTransacciones.textContent = String(ventasHoy.length);

            // ---------- B) KPI CAJA ACTUAL ----------
            if (caja && caja.idFichaje) {
                const saldoCaja = Number(caja.efectivo || 0) + Number(caja.transferencia || 0);
                if (kpiCaja) kpiCaja.textContent = `$ ${saldoCaja.toFixed(2)}`;
                if (kpiCajaNota) kpiCajaNota.textContent = `Turno abierto · #${caja.idCaja}`;
            } else {
                if (kpiCaja) kpiCaja.textContent = '$ 0.00';
                if (kpiCajaNota) kpiCajaNota.textContent = 'Caja cerrada';
            }

            // ---------- C) KPI STOCK Y LISTA DE STOCK BAJO (<= 10) ----------
            const totalUnidades = productos.reduce((acc, p) => acc + Number(p.stock || 0), 0);
            const bajos = productos
                .filter((p) => Number(p.stock || 0) <= 10)
                .sort((a, b) => Number(a.stock) - Number(b.stock));

            if (kpiStock) kpiStock.textContent = totalUnidades.toFixed(0);
            if (kpiStockNota) kpiStockNota.textContent = `${bajos.length} con stock bajo`;

            if (listaStockBajo) {
                if (!bajos.length) {
                    listaStockBajo.innerHTML = '<li><span>✅ Todo el inventario tiene buen stock</span></li>';
                } else {
                    listaStockBajo.innerHTML = bajos.slice(0, 5).map((p) => {
                        const stk = Number(p.stock || 0);
                        const claseTag = stk <= 5 ? 'dash-tag-red' : 'dash-tag-yellow';
                        return `
                            <li>
                                <span>${escapar(p.icon || '📦')} ${escapar(p.nombre)}</span>
                                <b class="dash-tag ${claseTag}">${stk} pz</b>
                            </li>
                        `;
                    }).join('');
                }
            }

            // ---------- D) GRÁFICA VENTAS DE LA SEMANA (LUN - DOM) ----------
            if (chartSemana) {
                const ahora = new Date();
                const diaSemanaActual = ahora.getDay();
                const diffLunes = diaSemanaActual === 0 ? -6 : 1 - diaSemanaActual;
                const lunes = new Date(ahora);
                lunes.setHours(0, 0, 0, 0);
                lunes.setDate(ahora.getDate() + diffLunes);

                const domingo = new Date(lunes);
                domingo.setDate(lunes.getDate() + 6);
                domingo.setHours(23, 59, 59, 999);

                const totalesPorDia = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

                ventas.forEach((v) => {
                    if (!v.fecha) return;
                    const [yy, mm, dd] = v.fecha.split('-').map(Number);
                    const fechaV = new Date(yy, mm - 1, dd);
                    if (fechaV >= lunes && fechaV <= domingo) {
                        totalesPorDia[fechaV.getDay()] += Number(v.montoTotal || 0);
                    }
                });

                const maxDia = Math.max(...Object.values(totalesPorDia), 1);

                chartSemana.querySelectorAll('.dash-bar').forEach((barra) => {
                    const d = Number(barra.dataset.dia);
                    const monto = totalesPorDia[d] || 0;
                    const porcentaje = monto > 0 ? Math.max(12, Math.round((monto / maxDia) * 100)) : 4;
                    barra.style.setProperty('--h', `${porcentaje}%`);
                    barra.title = `$ ${monto.toFixed(2)}`;
                    barra.classList.toggle('dash-bar-active', d === diaSemanaActual);
                });
            }

            // ---------- E) TABLA DE ÚLTIMAS VENTAS ----------
            if (tbodyVentas) {
                if (!ventas.length) {
                    tbodyVentas.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#666;">Aún no hay ventas registradas</td></tr>';
                } else {
                    tbodyVentas.innerHTML = ventas.slice(0, 6).map((v) => `
                        <tr>
                            <td>${String(v.idVenta).padStart(4, '0')}</td>
                            <td>Mostrador</td>
                            <td>${METODOS_PAGO[v.idTipoPago] || 'Efectivo'}</td>
                            <td>$ ${Number(v.montoTotal || 0).toFixed(2)}</td>
                            <td><span class="dash-tag dash-tag-green">Pagado</span></td>
                        </tr>
                    `).join('');
                }
            }
        } catch (err) {
            console.error('Error cargando datos del dashboard:', err);
            delete contDash.dataset.init;   // permitir reintento ante errores de red
        }
    }

    document.addEventListener('DOMContentLoaded', inicializarDashboard);
    new MutationObserver(inicializarDashboard).observe(document.body, { childList: true, subtree: true });
})();