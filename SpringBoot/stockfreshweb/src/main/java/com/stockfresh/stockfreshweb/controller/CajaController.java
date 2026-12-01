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
import com.stockfresh.stockfreshweb.security.AutorizacionService;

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
    private final AutorizacionService auth;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    private final Map<String, long[]> intentos = new ConcurrentHashMap<>();
    private final Map<Long, HttpSession> sesionesActivasCaja = new ConcurrentHashMap<>();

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
                          SimpMessagingTemplate messagingTemplate,
                          AutorizacionService auth) {
        this.cajaRepository = cajaRepository;
        this.turnoRepository = turnoRepository;
        this.operacionRepository = operacionRepository;
        this.localRepository = localRepository;
        this.messagingTemplate = messagingTemplate;
        this.auth = auth;
    }

    private boolean contrasenaValida(CajaCobro caja, String plano) {
        String guardada = caja.getContrasena();
        if (guardada == null) return false;
        if (guardada.startsWith("$2")) return encoder.matches(plano, guardada);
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

    private void invalidarSesionCaja(Long idCaja) {
        HttpSession s = sesionesActivasCaja.remove(idCaja);
        if (s != null) {
            try { s.invalidate(); } catch (IllegalStateException ignored) {}
        }
    }

    // ------------------------------------------------------------------
    // Consultas
    // ------------------------------------------------------------------

    @GetMapping("/turnos")
    public ResponseEntity<List<Turno>> listarTurnos(HttpSession sesion) {
        auth.obtenerRol(sesion);
        return ResponseEntity.ok(turnoRepository.findAll());
    }

    @GetMapping("/contexto")
    public ResponseEntity<?> contexto(HttpSession sesion) {
        String rol = auth.obtenerRol(sesion);

        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("rol", rol);
        ctx.put("nombre", String.valueOf(sesion.getAttribute("nombre")));

        if (AutorizacionService.ROL_ADMIN.equals(rol)) {
            List<Local> todos = localRepository.findAll();
            ctx.put("idUsuario", String.valueOf(sesion.getAttribute("idAdmin")));
            ctx.put("idLocal", todos.isEmpty() ? null : todos.get(0).getIdLocal());
            ctx.put("idCajaCobro", null);
        } else if (AutorizacionService.ROL_LOCATARIO.equals(rol)) {
            String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
            List<Local> locales = localRepository.findByIdLocatario(idLoc);
            ctx.put("idUsuario", idLoc);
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
        auth.exigirAccesoLocal(sesion, idLocal);

        if (auth.esCaja(sesion)) {
            Long idCajaSesion = (Long) sesion.getAttribute("idCajaCobro");
            List<CajaCobro> propia = cajaRepository.findById(idCajaSesion).map(List::of).orElse(List.of());
            return ResponseEntity.ok(propia);
        }

        List<CajaCobro> cajas = cajaRepository.findByIdLocal(idLocal);
        List<Map<String, Object>> resp = cajas.stream().map(c -> {
            boolean turnoAbierto = operacionRepository
                    .findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(c.getIdCajaCobro())
                    .isPresent();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("idCajaCobro", c.getIdCajaCobro());
            m.put("idLocal", c.getIdLocal());
            m.put("usuario", c.getUsuario());
            m.put("nombre", c.getNombre());
            m.put("estado", c.getEstado());
            m.put("status", c.getStatus());
            m.put("turnoAbierto", turnoAbierto);
            return m;
        }).toList();
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/activa/{idLocal}")
    public ResponseEntity<?> obtenerOperacionActiva(@PathVariable Long idLocal, HttpSession sesion) {
        auth.exigirAccesoLocal(sesion, idLocal);

        if (auth.esCaja(sesion)) {
            Long idCajaSesion = (Long) sesion.getAttribute("idCajaCobro");
            return operacionRepository.findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(idCajaSesion)
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.ok(Map.of("abierta", false)));
        }

        return operacionRepository.findFirstByIdLocalAndHoraCierreIsNullOrderByIdFichajeDesc(idLocal)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.ok(Map.of("abierta", false)));
    }

    @GetMapping("/pendientes")
    public ResponseEntity<?> pendientes(HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        if (AutorizacionService.ROL_ADMIN.equals(rol)) {
            return ResponseEntity.ok(cajaRepository.findAll().stream()
                    .filter(c -> PENDIENTE.equals(c.getEstado()))
                    .toList());
        }
        String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
        return ResponseEntity.ok(cajaRepository.findByIdLocatarioAndEstado(idLoc, PENDIENTE));
    }

    @GetMapping("/estado/{idCaja}")
    public ResponseEntity<?> estado(@PathVariable Long idCaja, HttpSession sesion) {
        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        auth.exigirAccesoCaja(sesion, caja);

        boolean abierta = operacionRepository
                .findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(idCaja)
                .isPresent();

        return ResponseEntity.ok(Map.of(
            "estado", caja.getEstado(),
            "status", caja.getStatus(),
            "abierta", abierta
        ));
    }

    // ------------------------------------------------------------------
    // Apertura / Cierre normal (solo Caja sobre SU propia caja)
    // ------------------------------------------------------------------

    @PostMapping("/aperturar")
    @Transactional
    public ResponseEntity<?> aperturarCaja(@RequestBody AperturaRequest datos, HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_CAJA, AutorizacionService.ROL_ADMIN);

        if (datos.idLocal() == null || datos.idCaja() == null || datos.idTurno() == null
            || datos.fondoInicial() == null || datos.fecha() == null || datos.horaApertura() == null) {
            return ResponseEntity.badRequest().body("Completa todos los campos de apertura");
        }
        if (datos.fondoInicial().signum() < 0) {
            return ResponseEntity.badRequest().body("El fondo inicial no puede ser negativo");
        }

        auth.exigirAccesoLocal(sesion, datos.idLocal());

        if (!turnoRepository.existsById(datos.idTurno())) {
            return ResponseEntity.badRequest().body("Turno no válido");
        }

        CajaCobro caja = cajaRepository.findById(datos.idCaja()).orElse(null);
        if (caja == null || !caja.getIdLocal().equals(datos.idLocal())) {
            return ResponseEntity.status(404).body("Caja no encontrada");
        }
        auth.exigirAccesoCaja(sesion, caja);

        if (operacionRepository.findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(caja.getIdCajaCobro()).isPresent()) {
            return ResponseEntity.status(409).body("Tu caja ya está abierta. Ciérrala antes de volver a aperturar.");
        }

        if (AutorizacionService.ROL_CAJA.equals(rol) && !"CONECTADA".equals(caja.getEstado())) {
            return ResponseEntity.status(403).body("Tu caja aún no ha sido autorizada por el locatario");
        }

        Operacion op = new Operacion();
        op.setIdLocal(datos.idLocal());
        op.setIdCaja(caja.getIdCajaCobro());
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

    /**
     * Cierre normal del puesto de trabajo:
     * - La Caja solo puede cerrar SU propia caja abierta.
     * - Al cerrar, pasa a DESCONECTADA y se cierra su sesión; si quiere volver a abrir,
     *   debe volver a iniciar sesión y solicitar autorización al locatario.
     */
    @PutMapping("/cerrar")
    @Transactional
    public ResponseEntity<?> cerrarCaja(@RequestBody CierreRequest datos, HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_CAJA, AutorizacionService.ROL_ADMIN);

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

        CajaCobro caja = cajaRepository.findById(op.getIdCaja()).orElse(null);
        auth.exigirAccesoCaja(sesion, caja);

        op.setHoraCierre(datos.horaCierre());
        op.setFondoFinal(datos.fondoFinal());
        if (datos.numTransaccion() != null) op.setNumTransaccion(datos.numTransaccion());
        if (datos.efectivo() != null) op.setEfectivo(datos.efectivo());
        if (datos.transferencia() != null) op.setTransferencia(datos.transferencia());
        operacionRepository.save(op);

        caja.setStatus("Inactiva");
        caja.setEstado("DESCONECTADA");
        cajaRepository.save(caja);

        sesionesActivasCaja.remove(caja.getIdCajaCobro());
        if (AutorizacionService.ROL_CAJA.equals(rol)) {
            sesion.invalidate();
        }

        return ResponseEntity.ok(Map.of(
            "mensaje", "Caja cerrada. Para volver a abrirla deberás solicitar autorización al locatario."
        ));
    }

    /**
     * Cierre forzado / expulsión por parte del Locatario o Administrador:
     * cierra la operación abierta (si existe), pasa la caja a DESCONECTADA,
     * invalida la sesión de la terminal y le avisa por WebSocket ("BOTADA").
     */
    @PutMapping("/forzar-cierre/{idCaja}")
    @Transactional
    public ResponseEntity<?> forzarCierreCaja(@PathVariable Long idCaja, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        auth.exigirAccesoCaja(sesion, caja);

        operacionRepository.findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(idCaja)
                .ifPresent(op -> {
                    op.setHoraCierre(LocalTime.now());
                    if (op.getFondoFinal() == null) {
                        op.setFondoFinal(op.getEfectivo());
                    }
                    operacionRepository.save(op);
                });

        caja.setStatus("Inactiva");
        caja.setEstado("DESCONECTADA");
        cajaRepository.save(caja);

        invalidarSesionCaja(idCaja);
        messagingTemplate.convertAndSend("/topic/caja/" + idCaja + "/estado", "BOTADA");

        return ResponseEntity.ok(Map.of("mensaje", "Caja cerrada y empleado desconectado de su puesto"));
    }

    // ------------------------------------------------------------------
    // Flujo de pase de lista (login de caja -> aprobación del locatario/admin)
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

        HttpSession actual = request.getSession(false);
        boolean hayDuenoOAdmin = actual != null
                && (AutorizacionService.ROL_LOCATARIO.equals(actual.getAttribute("rol"))
                    || AutorizacionService.ROL_ADMIN.equals(actual.getAttribute("rol")));
        if (!hayDuenoOAdmin) {
            if (actual != null) actual.invalidate();
            HttpSession s = request.getSession(true);
            s.setAttribute("rol", AutorizacionService.ROL_CAJA);
            s.setAttribute("idCajaCobro", caja.getIdCajaCobro());
            s.setAttribute("idLocal", caja.getIdLocal());
            s.setAttribute("nombre", caja.getNombre());
            sesionesActivasCaja.put(caja.getIdCajaCobro(), s);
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
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        auth.exigirAccesoCaja(sesion, caja);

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
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        CajaCobro caja = cajaRepository.findById(idCaja).orElse(null);
        auth.exigirAccesoCaja(sesion, caja);

        if (!PENDIENTE.equals(caja.getEstado())) {
            return ResponseEntity.status(409).body("La caja no tiene una solicitud pendiente");
        }

        caja.setStatus("Inactiva");
        caja.setEstado("DESCONECTADA");
        cajaRepository.save(caja);

        invalidarSesionCaja(idCaja);
        messagingTemplate.convertAndSend("/topic/caja/" + caja.getIdCajaCobro() + "/estado", "RECHAZADA");

        return ResponseEntity.ok(Map.of("mensaje", "Solicitud rechazada"));
    }

    @PostMapping("/logout-caja")
    public ResponseEntity<?> logoutCaja(HttpSession sesion) {
        if (sesion != null && AutorizacionService.ROL_CAJA.equals(sesion.getAttribute("rol"))) {
            Object idCaja = sesion.getAttribute("idCajaCobro");
            if (idCaja instanceof Long id) {
                sesionesActivasCaja.remove(id);
                cajaRepository.findById(id).ifPresent(c -> {
                    if (operacionRepository.findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(id).isEmpty()) {
                        c.setEstado("DESCONECTADA");
                        c.setStatus("Inactiva");
                        cajaRepository.save(c);
                    }
                });
            }
            sesion.invalidate();
        }
        return ResponseEntity.ok(Map.of("mensaje", "Sesión de caja cerrada"));
    }
}