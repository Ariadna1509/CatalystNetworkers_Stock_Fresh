package com.stockfresh.stockfreshweb.controller;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import com.stockfresh.stockfreshweb.model.*;
import com.stockfresh.stockfreshweb.repository.*;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/cajas")
public class CajaController {

    private static final String PENDIENTE = "PENDIENTE_APROBACION";
    private static final int MAX_INTENTOS = 5;
    private static final long BLOQUEO_MS = 5 * 60 * 1000L;

    private final SimpMessagingTemplate messagingTemplate;
    private final CajaCobroRepository cajaRepository;
    private final TurnoRepository turnoRepository;
    private final OperacionRepository operacionRepository;
    private final LocalRepository localRepository;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    // usuario -> [fallos, momento del último fallo]
    private final Map<String, long[]> intentos = new ConcurrentHashMap<>();

    public record AperturaRequest(
        Long idLocal,
        Long idCaja,
        Long idTurno,
        BigDecimal fondoInicial,
        LocalDate fecha,
        LocalTime horaApertura
    ) {}

    public record CierreRequest(
        Long idFichaje,
        LocalTime horaCierre,
        BigDecimal fondoFinal,
        Integer numTransaccion,
        BigDecimal efectivo,
        BigDecimal transferencia
    ) {}

    public record CajaLoginRequest(
        String usuario,
        String contrasena
    ) {}

    public record NotificacionCajaDTO(
        Long idCajaCobro,
        String nombreCaja,
        String usuario,
        String mensaje
    ) {}

    public CajaController(CajaCobroRepository cajaRepository,
                          TurnoRepository turnoRepository,
                          OperacionRepository operacionRepository,
                          LocalRepository localRepository,
                          SimpMessagingTemplate messagingTemplate) {
        this.cajaRepository = cajaRepository;
        this.turnoRepository = turnoRepository;
        this.operacionRepository = operacionRepository;
        this.localRepository = localRepository;
        this.messagingTemplate = messagingTemplate;
    }

    // ------------------------------------------------------------------
    // Helpers de sesión / permisos
    // ------------------------------------------------------------------

    private boolean esCaja(HttpSession s) {
        return "Caja".equals(s.getAttribute("rol"));
    }

    /** Locatario dueño del local, o cajero asignado a ese local. */
    private boolean puedeOperarLocal(HttpSession s, Long idLocal) {
        if (idLocal == null) return false;
        Object idLoc = s.getAttribute("idLocatario");
        if (idLoc != null) {
            Local l = localRepository.findById(idLocal).orElse(null);
            return l != null && idLoc.toString().equals(l.getIdLocatario());
        }
        return esCaja(s) && idLocal.equals(s.getAttribute("idLocal"));
    }

    private boolean contrasenaValida(CajaCobro caja, String plano) {
        String guardada = caja.getContrasena();
        if (guardada == null) return false;
        if (guardada.startsWith("$2")) return encoder.matches(plano, guardada);
        // Cuentas antiguas en texto plano: se validan y se migran a BCrypt.
        if (guardada.equals(plano)) {
            caja.setContrasena(encoder.encode(plano));
            return true;
        }
        return false;
    }

    private boolean bloqueado(String usuario) {
        long[] r = intentos.get(usuario);
        if (r == null) return false;
        if (System.currentTimeMillis() - r[1] > BLOQUEO_MS) {
            intentos.remove(usuario);
            return false;
        }
        return r[0] >= MAX_INTENTOS;
    }

    private void registrarFallo(String usuario) {
        long ahora = System.currentTimeMillis();
        intentos.compute(usuario, (k, v) ->
            (v == null || ahora - v[1] > BLOQUEO_MS) ? new long[]{1, ahora} : new long[]{v[0] + 1, ahora});
    }

    // ------------------------------------------------------------------
    // Consultas
    // ------------------------------------------------------------------

    @GetMapping("/turnos")
    public ResponseEntity<List<Turno>> listarTurnos() {
        return ResponseEntity.ok(turnoRepository.findAll());
    }

    /** Contexto de la sesión actual (sirve igual para locatario o cajero). */
    @GetMapping("/contexto")
    public ResponseEntity<?> contexto(HttpSession sesion) {
        Object rol = sesion.getAttribute("rol");
        if (rol == null) return ResponseEntity.status(401).body("Inicia sesión");

        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("rol", rol.toString());
        ctx.put("nombre", String.valueOf(sesion.getAttribute("nombre")));

        Object idLoc = sesion.getAttribute("idLocatario");
        if (idLoc != null) {
            List<Local> locales = localRepository.findByIdLocatario(idLoc.toString());
            ctx.put("idUsuario", idLoc.toString());
            ctx.put("idLocal", locales.isEmpty() ? null : locales.get(0).getIdLocal());
            ctx.put("idCajaCobro", null);
        } else {
            ctx.put("idUsuario", String.valueOf(sesion.getAttribute("idCajaCobro")));
            ctx.put("idLocal", sesion.getAttribute("idLocal"));
            ctx.put("idCajaCobro", sesion.getAttribute("idCajaCobro"));
        }
        return ResponseEntity.ok(ctx);
    }

    @GetMapping("/local/{idLocal}")
    public ResponseEntity<?> listarCajasPorLocal(@PathVariable Long idLocal, HttpSession sesion) {
        if (sesion.getAttribute("rol") == null) return ResponseEntity.status(401).body("Inicia sesión");

        Local local = localRepository.findById(idLocal).orElse(null);
        if (local == null) return ResponseEntity.status(404).body("Local no localizado");
        if (!puedeOperarLocal(sesion, idLocal)) {
            return ResponseEntity.status(403).body("Ese local no es tuyo");
        }

        // El cajero solo ve su propia caja
        if (esCaja(sesion) && sesion.getAttribute("idLocatario") == null) {
            Long idCajaSesion = (Long) sesion.getAttribute("idCajaCobro");
            List<CajaCobro> propia = cajaRepository.findById(idCajaSesion).map(List::of).orElse(List.of());
            return ResponseEntity.ok(propia);
        }

        List<CajaCobro> cajas = cajaRepository.findByIdLocal(idLocal);
        if (cajas.isEmpty()) {
            CajaCobro cajaDefault = new CajaCobro();
            cajaDefault.setIdLocal(idLocal);
            cajaDefault.setIdLocatario(local.getIdLocatario());
            cajaDefault.setUsuario("caja_local_" + idLocal);
            cajaDefault.setNombre("Caja Principal #1");
            cajaDefault.setContrasena(encoder.encode("1234"));
            cajaDefault.setStatus("Inactiva");
            cajaRepository.save(cajaDefault);
            cajas = List.of(cajaDefault);
        }

        return ResponseEntity.ok(cajas);
    }

    @GetMapping("/activa/{idLocal}")
    public ResponseEntity<?> obtenerOperacionActiva(@PathVariable Long idLocal, HttpSession sesion) {
        if (sesion.getAttribute("rol") == null) return ResponseEntity.status(401).body("Inicia sesión");
        if (!puedeOperarLocal(sesion, idLocal)) {
            return ResponseEntity.status(403).body("No tienes permiso sobre este local");
        }

        return operacionRepository.findFirstByIdLocalAndHoraCierreIsNullOrderByIdFichajeDesc(idLocal)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.ok(Map.of("abierta", false)));
    }

    /** Solicitudes de pase de lista que llegaron cuando el locatario no estaba conectado. */
    @GetMapping("/pendientes")
    public ResponseEntity<?> pendientes(HttpSession sesion) {
        Object idLoc = sesion.getAttribute("idLocatario");
        if (idLoc == null) return ResponseEntity.status(401).body("Inicia sesión");
        return ResponseEntity.ok(cajaRepository.findByIdLocatarioAndEstado(idLoc.toString(), PENDIENTE));
    }

    /** Estado actual de una caja: la terminal lo consulta al conectar para no perder mensajes. */
    @GetMapping("/estado/{idCaja}")
    public ResponseEntity<?> estado(@PathVariable Long idCaja, HttpSession sesion) {
        if (sesion.getAttribute("rol") == null) return ResponseEntity.status(401).body("Inicia sesión");

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        if (caja == null) return ResponseEntity.status(404).body("Caja no encontrada");

        boolean esSuCaja = esCaja(sesion) && idCaja.equals(sesion.getAttribute("idCajaCobro"));
        boolean esDueno = sesion.getAttribute("idLocatario") != null
                && sesion.getAttribute("idLocatario").toString().equals(caja.getIdLocatario());
        if (!esSuCaja && !esDueno) return ResponseEntity.status(403).body("Sin permiso");

        return ResponseEntity.ok(Map.of("estado", caja.getEstado(), "status", caja.getStatus()));
    }

    // ------------------------------------------------------------------
    // Apertura / cierre
    // ------------------------------------------------------------------

    @PostMapping("/aperturar")
    @Transactional
    public ResponseEntity<?> aperturarCaja(@RequestBody AperturaRequest datos, HttpSession sesion) {
        if (sesion.getAttribute("rol") == null) return ResponseEntity.status(401).body("Inicia sesión");

        if (datos.idLocal() == null || datos.idCaja() == null || datos.idTurno() == null
            || datos.fondoInicial() == null || datos.fecha() == null || datos.horaApertura() == null) {
            return ResponseEntity.badRequest().body("Completa todos los campos de apertura");
        }
        if (datos.fondoInicial().signum() < 0) {
            return ResponseEntity.badRequest().body("El fondo inicial no puede ser negativo");
        }
        if (!puedeOperarLocal(sesion, datos.idLocal())) {
            return ResponseEntity.status(403).body("No tienes permiso sobre este local");
        }
        if (!turnoRepository.existsById(datos.idTurno())) {
            return ResponseEntity.badRequest().body("Turno no válido");
        }

        if (operacionRepository.findFirstByIdLocalAndHoraCierreIsNullOrderByIdFichajeDesc(datos.idLocal()).isPresent()) {
            return ResponseEntity.status(409).body("Ya tienes una caja abierta. Realiza el cierre antes de abrir otra.");
        }

        CajaCobro caja = cajaRepository.findById(datos.idCaja()).orElse(null);
        if (caja == null || !caja.getIdLocal().equals(datos.idLocal())) {
            return ResponseEntity.status(404).body("Caja no encontrada");
        }

        // El cajero solo puede abrir su propia caja y solo si ya fue autorizada
        if (sesion.getAttribute("idLocatario") == null && esCaja(sesion)) {
            if (!datos.idCaja().equals(sesion.getAttribute("idCajaCobro"))) {
                return ResponseEntity.status(403).body("Solo puedes abrir tu propia caja");
            }
            if (!"CONECTADA".equals(caja.getEstado())) {
                return ResponseEntity.status(403).body("Tu caja aún no ha sido autorizada");
            }
        }

        Operacion op = new Operacion();
        op.setIdLocal(datos.idLocal());
        op.setIdCaja(datos.idCaja());
        op.setIdTurno(datos.idTurno());
        op.setFecha(datos.fecha());
        op.setHoraApertura(datos.horaApertura());
        op.setFondoInicial(datos.fondoInicial());
        op.setEfectivo(datos.fondoInicial());
        op.setTransferencia(BigDecimal.ZERO);
        op.setNumTransaccion(0);

        operacionRepository.save(op);

        caja.setStatus("Activa");
        caja.setEstado("CONECTADA");
        cajaRepository.save(caja);

        return ResponseEntity.ok(Map.of(
            "mensaje", "Caja aperturada correctamente",
            "idFichaje", op.getIdFichaje()
        ));
    }

    @PutMapping("/cerrar")
    @Transactional
    public ResponseEntity<?> cerrarCaja(@RequestBody CierreRequest datos, HttpSession sesion) {
        if (sesion.getAttribute("rol") == null) return ResponseEntity.status(401).body("Inicia sesión");

        if (datos.idFichaje() == null || datos.horaCierre() == null || datos.fondoFinal() == null) {
            return ResponseEntity.badRequest().body("Completa los datos obligatorios del cierre");
        }
        if (datos.fondoFinal().signum() < 0) {
            return ResponseEntity.badRequest().body("El fondo final no puede ser negativo");
        }

        Operacion op = operacionRepository.findById(datos.idFichaje()).orElse(null);
        if (op == null) {
            return ResponseEntity.status(404).body("Operación de caja no encontrada");
        }
        if (op.getHoraCierre() != null) {
            return ResponseEntity.status(409).body("Esta caja ya fue cerrada anteriormente");
        }
        if (!puedeOperarLocal(sesion, op.getIdLocal())) {
            return ResponseEntity.status(403).body("No tienes permiso para cerrar esta caja");
        }
        if (sesion.getAttribute("idLocatario") == null && esCaja(sesion)
            && !op.getIdCaja().equals(sesion.getAttribute("idCajaCobro"))) {
            return ResponseEntity.status(403).body("Solo puedes cerrar tu propia caja");
        }

        op.setHoraCierre(datos.horaCierre());
        op.setFondoFinal(datos.fondoFinal());
        if (datos.numTransaccion() != null) op.setNumTransaccion(datos.numTransaccion());
        if (datos.efectivo() != null) op.setEfectivo(datos.efectivo());
        if (datos.transferencia() != null) op.setTransferencia(datos.transferencia());

        operacionRepository.save(op);

        CajaCobro caja = cajaRepository.findById(op.getIdCaja()).orElse(null);
        if (caja != null) {
            caja.setStatus("Inactiva");
            caja.setEstado("DESCONECTADA");
            cajaRepository.save(caja);
        }

        return ResponseEntity.ok(Map.of("mensaje", "Cierre de caja registrado exitosamente"));
    }

    // ------------------------------------------------------------------
    // Flujo de pase de lista (login de caja -> aprobación del locatario)
    // ------------------------------------------------------------------

    @PostMapping("/login-caja")
    public ResponseEntity<?> loginCaja(@RequestBody CajaLoginRequest datos, HttpServletRequest request) {
        if (datos.usuario() == null || datos.contrasena() == null
            || datos.usuario().isBlank() || datos.contrasena().isBlank()) {
            return ResponseEntity.badRequest().body("Ingresa usuario y contraseña");
        }

        String usuario = datos.usuario().trim();
        if (bloqueado(usuario)) {
            return ResponseEntity.status(429).body("Demasiados intentos. Espera unos minutos.");
        }

        CajaCobro caja = cajaRepository.findByUsuario(usuario).orElse(null);
        if (caja == null || !contrasenaValida(caja, datos.contrasena().trim())) {
            registrarFallo(usuario);
            return ResponseEntity.status(401).body("Credenciales de caja incorrectas");
        }
        intentos.remove(usuario);

        caja.setEstado(PENDIENTE);
        caja.setStatus("Pendiente");
        caja.setFechaSolicitud(LocalDateTime.now());
        cajaRepository.save(caja);

        // Sesión propia del cajero (sin idLocatario: no tiene permisos de dueño).
        // Si en este navegador ya hay un locatario con sesión, NO se pisa (útil al probar en pestañas).
        HttpSession actual = request.getSession(false);
        boolean hayLocatario = actual != null && actual.getAttribute("idLocatario") != null;
        if (!hayLocatario) {
            if (actual != null) actual.invalidate();
            HttpSession s = request.getSession(true);
            s.setAttribute("rol", "Caja");
            s.setAttribute("idCajaCobro", caja.getIdCajaCobro());
            s.setAttribute("idLocal", caja.getIdLocal());
            s.setAttribute("nombre", caja.getNombre());
        }

        String nombre = caja.getNombre() != null ? caja.getNombre() : "Caja";
        NotificacionCajaDTO notificacion = new NotificacionCajaDTO(
            caja.getIdCajaCobro(),
            nombre,
            caja.getUsuario() != null ? caja.getUsuario() : "",
            "La caja " + nombre + " solicita pase de lista."
        );

        String locatarioId = caja.getIdLocatario() != null ? caja.getIdLocatario().trim() : "";
        messagingTemplate.convertAndSend("/topic/locatario/" + locatarioId + "/notificaciones", notificacion);

        return ResponseEntity.ok(Map.of(
            "mensaje", "Sesión iniciada. Esperando autorización.",
            "idCajaCobro", caja.getIdCajaCobro(),
            "idLocal", caja.getIdLocal()
        ));
    }

    @PutMapping("/autorizar/{idCaja}")
    @Transactional
    public ResponseEntity<?> autorizarCaja(@PathVariable Long idCaja, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión como locatario");

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        if (caja == null) return ResponseEntity.status(404).body("Caja no encontrada");
        if (!idSesion.toString().equals(caja.getIdLocatario())) {
            return ResponseEntity.status(403).body("No tienes permisos sobre esta caja");
        }
        if (!PENDIENTE.equals(caja.getEstado())) {
            return ResponseEntity.status(409).body("La caja no tiene una solicitud pendiente");
        }

        caja.setStatus("Activa");
        caja.setEstado("CONECTADA");
        cajaRepository.save(caja);

        messagingTemplate.convertAndSend("/topic/caja/" + caja.getIdCajaCobro() + "/estado", "APROBADA");

        return ResponseEntity.ok(Map.of("mensaje", "Caja autorizada con éxito"));
    }

    @PutMapping("/rechazar/{idCaja}")
    @Transactional
    public ResponseEntity<?> rechazarCaja(@PathVariable Long idCaja, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión como locatario");

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        if (caja == null) return ResponseEntity.status(404).body("Caja no encontrada");
        if (!idSesion.toString().equals(caja.getIdLocatario())) {
            return ResponseEntity.status(403).body("No tienes permisos sobre esta caja");
        }
        if (!PENDIENTE.equals(caja.getEstado())) {
            return ResponseEntity.status(409).body("La caja no tiene una solicitud pendiente");
        }

        caja.setStatus("Inactiva");
        caja.setEstado("DESCONECTADA");
        cajaRepository.save(caja);

        messagingTemplate.convertAndSend("/topic/caja/" + caja.getIdCajaCobro() + "/estado", "RECHAZADA");

        return ResponseEntity.ok(Map.of("mensaje", "Solicitud rechazada"));
    }

    @PostMapping("/logout-caja")
    public ResponseEntity<?> logoutCaja(HttpSession sesion) {
        // Solo cierra sesiones de cajero; nunca la de un locatario
        if (esCaja(sesion)) sesion.invalidate();
        return ResponseEntity.ok(Map.of("mensaje", "Sesión de caja cerrada"));
    }
}