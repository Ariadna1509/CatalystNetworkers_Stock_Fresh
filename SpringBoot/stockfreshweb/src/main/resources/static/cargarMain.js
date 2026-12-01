let sesionActiva = false;
let sesionActual = null;

const RUTAS_NAV = {
    ventasInfo: 'Ventas.html',
    cajaInfo: 'Caja.html',
    gestionInfo: 'gestioninventario.html',
    historialInfo: 'historial.html',
    reportesInfo: 'reportesyg.html'
};
const ACCIONES = {
    login: cargarLogin,
    registro: cargarRegistro,
    perfil: verPerfil
};

function estoyIndex() {
    return document.body.dataset.pagina === "index";
}

function forzarIndex(action) {
    if (estoyIndex()) return false;
    sessionStorage.setItem('accionPendiente', action);
    window.location.href = 'index.html';
    return true;
}

function ejecutarAccionPendiente() {
    const action = sessionStorage.getItem('accionPendiente');
    if (!action) return;
    sessionStorage.removeItem('accionPendiente');

    if (ACCIONES[action]) ACCIONES[action]();
}
document.addEventListener('DOMContentLoaded', ejecutarAccionPendiente);

function cargarMain() {
    window.location.href = "index.html";
}

async function cargarVista(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('No se pudo cargar ' + url);
    }
    document.querySelector('.principal').innerHTML = await response.text();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function cargarRegistro() {
    try { await cargarVista('Registro.html'); } catch (error) { console.error('Error:', error); }
}

async function cargarLogin() {
    if (forzarIndex('login')) return;
    try {
        await cargarVista('InicioSesionV2.html');
        if (typeof inicializarFigura === 'function') inicializarFigura();
    } catch (error) {
        console.error('Error:', error);
    }
}

async function cargarAgregarPerfil() {
    try { await cargarVista('AgregarLocal.html'); } catch (error) { console.error('Error:', error); }
}

async function cargarPerfil() {
    try { await cargarVista('Perfil.html'); } catch (error) { console.error('Error al cargar la vista:', error); }
}

async function cargarPerfilInfoPage() {
    try { await cargarVista('perfilInfoPage.html'); } catch (error) { console.error('Error al cargar la vista:', error); }
}

function actualizarNav(logueado, datosSesion = null) {
    sesionActiva = logueado;
    sesionActual = logueado ? datosSesion : null;
    const rol = sesionActual ? sesionActual.rol : null;

    const permitidosPorRol = {
        Administrador: ['ventasInfo', 'cajaInfo', 'gestionInfo', 'historialInfo', 'reportesInfo'],
        Locatario: ['ventasInfo', 'cajaInfo', 'gestionInfo', 'historialInfo', 'reportesInfo'],
        Caja: ['ventasInfo', 'cajaInfo']
    };

    for (const [id] of Object.entries(RUTAS_NAV)) {
        const link = document.getElementById(id);
        if (!link) continue;
        const li = link.closest('li') || link;

        if (link.hasAttribute('href') && !link.dataset.hrefInfo) {
            link.dataset.hrefInfo = link.getAttribute('href');
        }

        link.classList.remove('nav-disabled');
        link.removeAttribute('aria-disabled');

        if (logueado && rol) {
            const visible = (permitidosPorRol[rol] || []).includes(id);
            li.style.display = visible ? '' : 'none';
            link.removeAttribute('href');
            link.style.cursor = 'pointer';
        } else {
            li.style.display = '';
            if (link.dataset.hrefInfo) {
                link.setAttribute('href', link.dataset.hrefInfo);
            }
            link.style.cursor = '';
        }
    }

    const login = document.getElementById('button-login-dom');
    if (login) login.style.display = logueado ? 'none' : '';

    const btnLogoutNav = document.getElementById('button-logout-dom');
    if (btnLogoutNav) btnLogoutNav.style.display = logueado ? '' : 'none';

    const avatar = document.querySelector('.logo-usuario');
    if (avatar) {
        avatar.style.display = (rol === 'Caja') ? 'none' : '';
    }

    // Mostrar/conectar la canasta de chat en todas las vistas de Locatario (y Admin)
    if (typeof iniciarChatCanasta === 'function') {
        iniciarChatCanasta(logueado ? datosSesion : null);
    }

    // Mantener escucha de expulsión si la sesión activa es Caja
    if (logueado && rol === 'Caja' && datosSesion.idCajaCobro && typeof conectarWebSocketCaja === 'function') {
        conectarWebSocketCaja(datosSesion.idCajaCobro);
    }
}

async function cerrarSesionGlobal() {
    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    const rol = sesionActual ? sesionActual.rol : null;

    try {
        if (rol === 'Caja') {
            if (typeof desconectarWebSocketCaja === 'function') desconectarWebSocketCaja();
            await fetch(API + '/api/cajas/logout-caja', { method: 'POST', credentials: 'include' });
        } else {
            if (typeof detenerEscuchaLocatario === 'function') detenerEscuchaLocatario();
            if (typeof detenerChatCanasta === 'function') detenerChatCanasta();
            await fetch(API + '/api/auth/logout', { method: 'POST', credentials: 'include' });
        }
    } catch (e) {
        console.error('Error al cerrar sesión:', e);
    }

    localStorage.removeItem('locatario');
    localStorage.removeItem('locales');
    sessionStorage.removeItem('idLocatarioActual');
    actualizarNav(false, null);
    cargarMain();
}

async function irHome() {
    if (sesionActiva && sesionActual) {
        if (sesionActual.rol === 'Caja') {
            return await cargarVista('Caja.html');
        }
        return await cargarDashBoard();
    } else {
        cargarMain();
    }
}

async function cargarDashBoard() {
    try { await cargarVista('dashBoard.html'); } catch (e) { console.error('No se pudo cargar el dashboard', e); }
}

async function verPerfil() {
    if (forzarIndex('perfil')) return;

    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    let datos = null;
    try {
        const r = await fetch(API + '/api/auth/me', { credentials: 'include' });
        if (r.ok) datos = await r.json();
    } catch (e) {
        datos = null;
    }

    actualizarNav(Boolean(datos), datos);

    if (datos && datos.rol === 'Caja') {
        await cargarVista('Caja.html');
    } else if (datos) {
        await cargarPerfil();
    } else {
        await cargarPerfilInfoPage();
    }
}

async function verificarSesion() {
    const API = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8080';
    actualizarNav(false, null);
    try {
        const r = await fetch(API + '/api/auth/me', { credentials: 'include' });
        if (r.ok) {
            const datos = await r.json();
            actualizarNav(true, datos);
            return datos;
        }
    } catch (e) {
        actualizarNav(false, null);
    }
    return null;
}

document.addEventListener('click', (e) => {
    const link = e.target.closest('.header-nav a');
    if (!link) return;
    if (!sesionActiva) return;
    const ruta = RUTAS_NAV[link.id];
    if (!ruta) return;
    e.preventDefault();
    cargarVista(ruta).catch(err => console.error('Error:', err));
}, true);

document.addEventListener('DOMContentLoaded', verificarSesion);

// =======================================
//   FUNCIONES DE CADA SECCIÓN DEL NAV
// =======================================
async function cargarProductos() { try { await cargarVista('productos.html'); } catch (e) { console.error(e); } }
async function cargarRegistrarProducto() { try { await cargarVista('productoRegistro.html'); } catch (e) { console.error(e); } }
async function cargarRegistrarVenta() { try { await cargarVista('RegistrarVenta.html'); } catch (e) { console.error(e); } }
async function cargarEliminarProducto() { try { await cargarVista('eliminarProducto.html'); } catch (e) { console.error(e); } }
async function cargarVerProductos() { try { await cargarVista('consultarProducto.html'); } catch (e) { console.error(e); } }
async function cargarModificarProducto() { try { await cargarVista('editarProducto.html'); } catch (e) { console.error(e); } }
async function caragarNotifiacionesStock() { try { await cargarVista('alertaProducto.html'); } catch (e) { console.error(e); } }
async function cargarAperturaCaja() { try { await cargarVista('cajaApertura.html'); } catch (e) { console.error(e); } }
async function cargarCierreCaja() { try { await cargarVista('cajaCierre.html'); } catch (e) { console.error(e); } }
async function cargarRegistroVenta() { try { await cargarVista('RegistrarVenta.html'); } catch (e) { console.error(e); } }
async function cargarVerVenta() { try { await cargarVista('VerVenta.html'); } catch (e) { console.error(e); } }
async function cargarVerModificarVenta() { try { await cargarVista('VerModificarVenta.html'); } catch (e) { console.error(e); } }
async function cargarModificarVenta() { try { await cargarVista('ModificarVenta.html'); } catch (e) { console.error(e); } }
async function cargarEliminarVenta() { try { await cargarVista('EliminarVenta.html'); } catch (e) { console.error(e); } }