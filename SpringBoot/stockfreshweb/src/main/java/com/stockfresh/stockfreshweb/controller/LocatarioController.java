package com.stockfresh.stockfreshweb.controller;

import com.stockfresh.stockfreshweb.model.CajaCobro;
import com.stockfresh.stockfreshweb.model.Local;
import com.stockfresh.stockfreshweb.model.Locatario;
import com.stockfresh.stockfreshweb.repository.CajaCobroRepository;
import com.stockfresh.stockfreshweb.repository.LocalRepository;
import com.stockfresh.stockfreshweb.repository.LocatarioRepository;
import com.stockfresh.stockfreshweb.security.AutorizacionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/locatarios")
public class LocatarioController {

    private final CajaCobroRepository cajaCobroRepository;
    private final LocatarioRepository locatarioRepository;
    private final LocalRepository localRepository;
    private final AutorizacionService auth;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public record RegistroLocalRequest(
        String idLocatario,
        String nombre,
        String correoElectronico,
        String numeroTelefono
    ) {}

    public record RegistroRequest(
        String idLocatario,
        String nombre,
        String correoElectronico,
        String contrasena,
        String numeroCelular
    ) {}

    public record LoginRequest(
        String idLocatario,
        String contrasena
    ) {}

    public record PerfilLocatarioResponse(
        String idLocatario,
        String nombre,
        String correoElectronico,
        String numeroCelular,
        String rol
    ) {}

    public record ActualizarPerfilRequest(
        String nombre,
        String correoElectronico,
        String numeroCelular,
        String contrasena
    ) {}

    public record ActualizarLocalRequest(
        String nombre,
        String correoElectronico,
        String numeroTelefono
    ) {}

    public LocatarioController(LocatarioRepository locatarioRepository,
                               LocalRepository localRepository,
                               CajaCobroRepository cajaCobroRepository,
                               AutorizacionService auth) {
        this.locatarioRepository = locatarioRepository;
        this.localRepository = localRepository;
        this.cajaCobroRepository = cajaCobroRepository;
        this.auth = auth;
    }

    @PostMapping("/registro")
    public ResponseEntity<?> registrar(@RequestBody RegistroRequest datos, HttpServletRequest request) {
        if (vacio(datos.idLocatario()) || vacio(datos.nombre())
            || vacio(datos.correoElectronico()) || vacio(datos.contrasena())) {
            return ResponseEntity.badRequest().body("Completa todos los campos obligatorios");
        }

        String id = datos.idLocatario().trim();
        if (locatarioRepository.existsById(id)) {
            return ResponseEntity.status(409).body("El ID ya existe");
        }

        Locatario nuevo = new Locatario();
        nuevo.setIdLocatario(id);
        nuevo.setNombre(datos.nombre().trim());
        nuevo.setCorreoElectronico(datos.correoElectronico().trim());
        nuevo.setNumeroCelular(datos.numeroCelular() != null ? datos.numeroCelular().trim() : null);
        nuevo.setContrasena(passwordEncoder.encode(datos.contrasena()));
        nuevo.setRol(AutorizacionService.ROL_LOCATARIO);

        try {
            locatarioRepository.save(nuevo);

            HttpSession sesionAntigua = request.getSession(false);
            if (sesionAntigua != null) {
                sesionAntigua.invalidate();
            }
            HttpSession sesion = request.getSession(true);
            sesion.setAttribute("rol", nuevo.getRol());
            sesion.setAttribute("idLocatario", nuevo.getIdLocatario());
            sesion.setAttribute("nombre", nuevo.getNombre());

        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("Ese correo ya está registrado");
        }

        return ResponseEntity.ok(Map.of(
            "mensaje", "Registro exitoso",
            "idLocatario", nuevo.getIdLocatario(),
            "nombre", nuevo.getNombre(),
            "rol", nuevo.getRol()
        ));
    }

    @PostMapping("/registroLocal")
    @Transactional
    public ResponseEntity<?> registroLocal(@RequestBody RegistroLocalRequest datos, HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        if (vacio(datos.nombre()) || vacio(datos.correoElectronico()) || vacio(datos.numeroTelefono())) {
            return ResponseEntity.badRequest().body("Completa los datos");
        }

        String idLocatario = AutorizacionService.ROL_ADMIN.equals(rol)
                ? (datos.idLocatario() != null ? datos.idLocatario().trim() : "")
                : String.valueOf(sesion.getAttribute("idLocatario"));

        if (vacio(idLocatario) || !locatarioRepository.existsById(idLocatario)) {
            return ResponseEntity.status(404).body("El locatario no existe");
        }

        Local nuevo = new Local();
        nuevo.setIdLocatario(idLocatario);
        nuevo.setNombre(datos.nombre().trim());
        nuevo.setCorreoElectronico(datos.correoElectronico().trim());
        nuevo.setNumeroTelefono(datos.numeroTelefono().trim());

        try {
            localRepository.save(nuevo);
            CajaCobro c = new CajaCobro();
            c.setIdLocal(nuevo.getIdLocal());
            c.setIdLocatario(idLocatario);
            c.setUsuario("caja_local_" + nuevo.getIdLocal());
            c.setNombre("Caja Principal #1");
            c.setContrasena(passwordEncoder.encode("1234"));
            cajaCobroRepository.save(c);

        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("No se pudo registrar el local (datos duplicados o inválidos)");
        }

        return ResponseEntity.ok(Map.of("mensaje", "Registro exitoso", "idLocal", nuevo.getIdLocal()));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest datos, HttpServletRequest request) {
        if (vacio(datos.idLocatario()) || vacio(datos.contrasena())) {
            return ResponseEntity.status(401).body("Credenciales incorrectas");
        }

        Optional<Locatario> locatarioOpt = locatarioRepository.findById(datos.idLocatario().trim());
        if (locatarioOpt.isEmpty() || !passwordEncoder.matches(datos.contrasena(), locatarioOpt.get().getContrasena())) {
            return ResponseEntity.status(401).body("Credenciales incorrectas");
        }

        Locatario l = locatarioOpt.get();
        HttpSession vieja = request.getSession(false);
        if (vieja != null) {
            vieja.invalidate();
        }

        HttpSession sesion = request.getSession(true);
        sesion.setAttribute("idLocatario", l.getIdLocatario());
        sesion.setAttribute("nombre", l.getNombre());
        sesion.setAttribute("rol", l.getRol());

        return ResponseEntity.ok(Map.of(
            "idLocatario", l.getIdLocatario(),
            "nombre", l.getNombre(),
            "rol", l.getRol()
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        Object id = sesion.getAttribute("idLocatario");
        if (id == null) {
            return ResponseEntity.ok(Map.of(
                "idAdmin", sesion.getAttribute("idAdmin"),
                "nombre", String.valueOf(sesion.getAttribute("nombre")),
                "rol", String.valueOf(sesion.getAttribute("rol"))
            ));
        }
        return ResponseEntity.ok(Map.of(
            "idLocatario", id.toString(),
            "nombre", String.valueOf(sesion.getAttribute("nombre")),
            "rol", String.valueOf(sesion.getAttribute("rol"))
        ));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpSession sesion) {
        sesion.invalidate();
        return ResponseEntity.ok(Map.of("mensaje", "Sesión cerrada"));
    }

    @GetMapping("/perfil")
    public ResponseEntity<?> datosPerfil(HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        if (AutorizacionService.ROL_ADMIN.equals(rol)) {
            List<Local> todosLocales = localRepository.findAll();
            PerfilLocatarioResponse adminDto = new PerfilLocatarioResponse(
                String.valueOf(sesion.getAttribute("idAdmin")),
                String.valueOf(sesion.getAttribute("nombre")),
                "",
                "",
                rol
            );
            return ResponseEntity.ok(Map.of(
                "locatario", adminDto,
                "local", todosLocales
            ));
        }

        String idLocatario = String.valueOf(sesion.getAttribute("idLocatario"));
        Optional<Locatario> locatarioOpt = locatarioRepository.findById(idLocatario);
        if (locatarioOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Locatario no encontrado");
        }

        List<Local> locales = localRepository.findByIdLocatario(idLocatario);
        Locatario l = locatarioOpt.get();

        PerfilLocatarioResponse perfilDTO = new PerfilLocatarioResponse(
            l.getIdLocatario(),
            l.getNombre(),
            l.getCorreoElectronico(),
            l.getNumeroCelular(),
            l.getRol()
        );

        return ResponseEntity.ok(Map.of(
            "locatario", perfilDTO,
            "local", locales
        ));
    }

    @PutMapping("/actualizar")
    public ResponseEntity<?> actualizarPerfil(@RequestBody ActualizarPerfilRequest datos, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO);

        Locatario loc = locatarioRepository.findById(String.valueOf(sesion.getAttribute("idLocatario"))).orElse(null);
        if (loc == null) return ResponseEntity.status(404).body("Locatario no encontrado");

        if (vacio(datos.nombre()) || vacio(datos.correoElectronico())) {
            return ResponseEntity.badRequest().body("Nombre y correo son obligatorios");
        }

        loc.setNombre(datos.nombre().trim());
        loc.setCorreoElectronico(datos.correoElectronico().trim());
        loc.setNumeroCelular(datos.numeroCelular() != null ? datos.numeroCelular().trim() : null);

        if (!vacio(datos.contrasena())) {
            loc.setContrasena(passwordEncoder.encode(datos.contrasena().trim()));
        }

        try {
            locatarioRepository.save(loc);
            sesion.setAttribute("nombre", loc.getNombre());
            return ResponseEntity.ok(Map.of("mensaje", "Perfil actualizado"));
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("Ese correo ya está en uso por otra cuenta");
        }
    }

    @DeleteMapping("/eliminar")
    @Transactional
    public ResponseEntity<?> eliminarCuenta(HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO);

        String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
        Locatario loc = locatarioRepository.findById(idLoc).orElse(null);
        if (loc == null) return ResponseEntity.status(404).body("Cuenta no encontrada");

        List<Local> locales = localRepository.findByIdLocatario(idLoc);
        if (!locales.isEmpty()) {
            return ResponseEntity.status(409)
                    .body("Primero debes eliminar tu local antes de eliminar tu cuenta.");
        }

        locatarioRepository.delete(loc);
        sesion.invalidate();
        return ResponseEntity.ok(Map.of("mensaje", "Cuenta eliminada"));
    }

    @PutMapping("/locales/{idLocal}")
    public ResponseEntity<?> actualizarLocal(@PathVariable Long idLocal,
                                             @RequestBody ActualizarLocalRequest datos,
                                             HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        Local local = auth.exigirAccesoLocal(sesion, idLocal);

        if (vacio(datos.nombre())) {
            return ResponseEntity.badRequest().body("El nombre del local es obligatorio");
        }

        local.setNombre(datos.nombre().trim());
        local.setCorreoElectronico(datos.correoElectronico() != null ? datos.correoElectronico().trim() : null);
        local.setNumeroTelefono(datos.numeroTelefono() != null ? datos.numeroTelefono().trim() : null);

        localRepository.save(local);
        return ResponseEntity.ok(Map.of("mensaje", "Local actualizado"));
    }

    @DeleteMapping("/locales/{idLocal}")
    public ResponseEntity<?> eliminarLocal(@PathVariable Long idLocal, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        Local local = auth.exigirAccesoLocal(sesion, idLocal);

        try {
            localRepository.delete(local);
            return ResponseEntity.ok(Map.of("mensaje", "Local eliminado"));
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409)
                    .body("No puedes eliminar este local porque ya tiene productos, cajas o ventas registradas.");
        }
    }

    private boolean vacio(String texto) {
        return texto == null || texto.isBlank();
    }
}