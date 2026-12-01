package com.stockfresh.stockfreshweb.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import com.stockfresh.stockfreshweb.model.Administrador;
import com.stockfresh.stockfreshweb.model.Local;
import com.stockfresh.stockfreshweb.repository.AdministradorRepository;
import com.stockfresh.stockfreshweb.repository.LocalRepository;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/auth")
public class AuthController {

    private static final int MAX_INTENTOS = 5;
    private static final long BLOQUEO_MS = 5 * 60 * 1000L;

    private final AdministradorRepository administradorRepository;
    private final LocalRepository localRepository;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    private final Map<String, long[]> intentos = new ConcurrentHashMap<>();

    public record AdminLoginRequest(
        String usuario,
        String contrasena
    ) {}

    public AuthController(AdministradorRepository administradorRepository,
                          LocalRepository localRepository) {
        this.administradorRepository = administradorRepository;
        this.localRepository = localRepository;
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

    @PostMapping("/admin/login")
    public ResponseEntity<?> loginAdmin(@RequestBody AdminLoginRequest datos, HttpServletRequest request) {
        if (datos.usuario() == null || datos.contrasena() == null
            || datos.usuario().isBlank() || datos.contrasena().isBlank()) {
            return ResponseEntity.badRequest().body("Ingresa usuario y contraseña");
        }

        String usuario = datos.usuario().trim();
        if (bloqueado(usuario)) {
            return ResponseEntity.status(429).body("Demasiados intentos. Espera unos minutos.");
        }

        Administrador admin = administradorRepository.findByUsuario(usuario).orElse(null);
        if (admin == null || !Boolean.TRUE.equals(admin.getActivo())
            || !passwordEncoder.matches(datos.contrasena(), admin.getContrasena())) {
            registrarFallo(usuario);
            return ResponseEntity.status(401).body("Credenciales de administrador incorrectas");
        }
        intentos.remove(usuario);

        HttpSession vieja = request.getSession(false);
        if (vieja != null) {
            vieja.invalidate();
        }

        HttpSession sesion = request.getSession(true);
        sesion.setAttribute("rol", "Administrador");
        sesion.setAttribute("idAdmin", admin.getIdAdmin());
        sesion.setAttribute("nombre", admin.getNombre());

        return ResponseEntity.ok(Map.of(
            "rol", "Administrador",
            "idAdmin", admin.getIdAdmin(),
            "nombre", admin.getNombre()
        ));
    }

    /** Devuelve los datos de la sesión activa para cualquiera de los 3 roles. */
    @GetMapping("/me")
    public ResponseEntity<?> me(HttpSession sesion) {
        Object rolObj = sesion.getAttribute("rol");
        if (rolObj == null) {
            return ResponseEntity.status(401).body("No hay sesión activa");
        }

        String rol = rolObj.toString();
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("rol", rol);
        resp.put("nombre", String.valueOf(sesion.getAttribute("nombre")));

        switch (rol) {
            case "Administrador" -> {
                Object idAdmin = sesion.getAttribute("idAdmin");
                resp.put("idAdmin", idAdmin);
                resp.put("idUsuario", String.valueOf(idAdmin));
                resp.put("idLocatario", null);
                resp.put("idCajaCobro", null);
                resp.put("idLocal", null);
            }
            case "Locatario" -> {
                String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
                List<Local> locales = localRepository.findByIdLocatario(idLoc);
                resp.put("idLocatario", idLoc);
                resp.put("idUsuario", idLoc);
                resp.put("idLocal", locales.isEmpty() ? null : locales.get(0).getIdLocal());
                resp.put("idCajaCobro", null);
                resp.put("idAdmin", null);
            }
            case "Caja" -> {
                Object idCaja = sesion.getAttribute("idCajaCobro");
                resp.put("idCajaCobro", idCaja);
                resp.put("idLocal", sesion.getAttribute("idLocal"));
                resp.put("idUsuario", String.valueOf(idCaja));
                resp.put("idLocatario", null);
                resp.put("idAdmin", null);
            }
            default -> {
                return ResponseEntity.status(401).body("Rol no reconocido");
            }
        }

        return ResponseEntity.ok(resp);
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpSession sesion) {
        sesion.invalidate();
        return ResponseEntity.ok(Map.of("mensaje", "Sesión cerrada"));
    }
}