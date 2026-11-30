let sesionActiva = false;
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

//=======================================
//         FUNCIONA NO TOCAR!!
//=======================================

//=======================================
//         Redireccionamiento!!
//=======================================
function estoyIndex(){
    return document.body.dataset.pagina === "index";
}

function forzarIndex(action){
    if(estoyIndex()) return false;
    sessionStorage.setItem('accionPendiente', action);
    window.location.href = 'index.html';
    return true;
}

function ejecutarAccionPendiente(){
    const action = sessionStorage.getItem('accionPendiente');
    if(!action) return;
    sessionStorage.removeItem('accionPendiente');

    if(ACCIONES[action]) ACCIONES[action]();
}
document.addEventListener('DOMContentLoaded', ejecutarAccionPendiente);

//=======================================
//         Redireccionamiento!!
//=======================================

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
    try {
        await cargarVista('Registro.html');
    } catch (error) {
        console.error('Error:', error);
    }
}

async function cargarLogin() {

    if(forzarIndex('login')) return; //Inicio de método. :)

    try {
        await cargarVista('InicioSesionV2.html');
        if (typeof inicializarFigura === 'function') {
            inicializarFigura();
        }
    } catch (error) {
        console.error('Error:', error);
    }
}

async function cargarAgregarPerfil() {
    try {
        await cargarVista('AgregarLocal.html');
    } catch (error) {
        console.error('Error:', error);
    }
}

async function cargarPerfil() {
    try {
        await cargarVista('Perfil.html');
        if (typeof cargarDatosPerfil === 'function') {
            await cargarDatosPerfil(); 
        } 
    } catch (error) {
        console.error('Error al cargar la vista:', error);
    }
}

async function cargarPerfilInfoPage() {
    console.log("Cargando Página Información de Perfil...");
    try{
        await cargarVista('perfilInfoPage.html');
    } catch (error) {
        console.error('Error al cargar la vista:', error);
    }
}
/* 
async function AperturaCaja() {
    try {
        await cargarVista('AperturaCaja.html');
    } catch (error) {
        console.error('Error:', error);
    }
}

async function CierreCaja() {
    try {
        await cargarVista('CierreCaja.html');
    } catch (error) {
        console.error('Error:', error);
    }
}
*/

function actualizarNav(logueado) {
    sesionActiva = logueado;

    for (const [id, ruta] of Object.entries(RUTAS_NAV)) {
        const link = document.getElementById(id);
        if (!link) continue;

        // Guarda el href original del HTML (página informativa) la primera vez
        //Algo así: 
        // <a href="https://ejemplo.com">Contacto</a> (Esto en el HTML)
        // [Ejecutas Método] =>
        // <a href="https://ejemplo.com" data-href-info="https://ejemplo.com">Contacto</a>

        if (link.hasAttribute('href') && !link.dataset.hrefInfo) {
            link.dataset.hrefInfo = link.getAttribute('href');
        }

        link.classList.remove('nav-disabled');
        link.removeAttribute('aria-disabled');

        if (logueado) {
            // Con sesión: sin href, el listener carga la vista en .principal
            link.removeAttribute('href');
            link.style.cursor = 'pointer';
        } else {
            // Sin sesión: se restaura el href del HTML (página informativa)
            if (link.dataset.hrefInfo) {
                link.setAttribute('href', link.dataset.hrefInfo);
            }
            link.style.cursor = '';
        }
    }

    const login = document.getElementById('button-login-dom');
    if (login) login.style.display = logueado ? 'none' : '';
}

async function irHome() {
    if (sesionActiva) {
        return await cargarDashBoard();
    } else {
        cargarMain();
    }
}

async function cargarDashBoard() { 
    try {
        await cargarVista('dashBoard.html');
        actualizarNav(true);
    } catch (e) {
        console.error('No se pudo cargar el dashboard', e);
    }
}

async function verPerfil() {
    // Si estás en otra página (no index), vuelve al index y reintenta ahí
    if (forzarIndex('perfil')) return;

    // 1. Averiguar si hay sesión (sin redirigir a nadie)
    let logueado = false;
    try {
        const r = await fetch(API_BASE + '/api/locatarios/me', { credentials: 'include' });
        logueado = r.ok;
    } catch (e) {
        logueado = false;
    }

    // 2. Actualiza sesionActiva y el nav
    actualizarNav(logueado);

    // 3. Carga la vista que corresponde
    if (logueado) {
        await cargarPerfil();
    } else {
        await cargarPerfilInfoPage();
    }
}

async function verificarSesion() { 
    actualizarNav(false); // estado seguro mientras responde el backend
    try {
        const r = await fetch(API_BASE + '/api/locatarios/me', { credentials: 'include' });
        actualizarNav(r.ok);
    } catch (e) {
        actualizarNav(false);
    }
}

document.addEventListener('click', (e) => {
    const link = e.target.closest('.header-nav a');
    if (!link) return;

    // Sin sesión: deja que el enlace navegue normal a su href informativo
    if (!sesionActiva) return;

    const ruta = RUTAS_NAV[link.id];
    if (!ruta) return;

    e.preventDefault();
    cargarVista(ruta).catch(err => console.error('Error:', err));
}, true);

document.addEventListener('DOMContentLoaded', verificarSesion);

//=======================================
//         FUNCIONA NO TOCAR!!
//======================================= 

//=======================================
//   FUNCIoNES DE CaDA SeCCIÓN DEl NAv
//=======================================
async function cargarProductos() {
    try {
        await cargarVista('productos.html');   
    } catch (error) {
        console.error('Error:', error);  
    }
}

async function cargarRegistrarProducto(){
    try{
        await cargarVista('productoRegistro.html');
    } catch (error){
        console.error('Error', error);
    }
}
async function cargarRegistrarVenta() {
    try{
        await cargarVista('RegistrarVenta.html');
    }catch (error){
        console.error('Error', error);
    }
}

async function cargarEliminarProducto() {
    try{
        await cargarVista('eliminarProducto.html');
    } catch (error){
        console.error('Error', error);
    }
}
async function cargarVerProductos() {
    try{
        await cargarVista('consultarProducto.html');
    } catch (error){
        console.error('Error', error);
    }
}
async function cargarModificarProducto() {
    try{
        await cargarVista('editarProducto.html');
    }catch (error){
        console.error('Error', error);
    }
}
async function caragarNotifiacionesStock() {
    try{
        await cargarVista('alertaProducto.html');
    } catch (error){
        console.error('Error', error);
    }
}
async function cargarAperturaCaja() { 
    try{
        await cargarVista('cajaApertura.html');
    }catch (error){
        console.error('Error', error);
    }
}
async function cargarCierreCaja() {
    try{
        await cargarVista('cajacierre.html');
    }catch (error) {
        console.error('Error', error);
    } 
}

async function cargarRegistroVenta() {
    try{
        await cargarVista('RegistrarVenta.html');
    }catch(error){
        console.error('Error', error);
    }
}
async function cargarVerVenta() {
    try{
        await cargarVista('VerVenta.html');
    }catch(error){
        console.error('Error', error);
    }
}
async function cargarVerModificarVenta() {
    try{
        await cargarVista('VerModificarVenta.html');
    }catch(error){
        console.error('Error', error);
    }
}
async function cargarModificarVenta() {
    try{
        await cargarVista('ModificarVenta.html');
    }catch(error){
        console.error('Error', error);
    }
}
async function cargarEliminarVenta() {
    try{
        await cargarVista('EliminarVenta.html');
    }catch(error){
        console.error('Error', error);
    }
}

async function cargarVerModificarVenta() {
    try{
        await cargarVista('VerModificarVenta.html');
    }catch(erro){
        console.error('Error', error);
    }
}