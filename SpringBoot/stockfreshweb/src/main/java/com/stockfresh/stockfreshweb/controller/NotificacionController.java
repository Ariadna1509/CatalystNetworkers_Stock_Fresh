package com.stockfresh.stockfreshweb.controller;

import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Notificacion;
import com.stockfresh.stockfreshweb.repository.NotificacionRepository;
import com.stockfresh.stockfreshweb.security.AutorizacionService;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/notificaciones")
public class NotificacionController {

    private final NotificacionRepository notificacionRepository;
    private final AutorizacionService auth;

    public NotificacionController(NotificacionRepository notificacionRepository,
                                  AutorizacionService auth) {
        this.notificacionRepository = notificacionRepository;
        this.auth = auth;
    }

    @GetMapping("/local/{idLocal}")
    public ResponseEntity<?> listarPorLocal(@PathVariable Long idLocal, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        auth.exigirAccesoLocal(sesion, idLocal);

        return ResponseEntity.ok(notificacionRepository.findByIdLocalOrderByFechaHoraDesc(idLocal));
    }

    @DeleteMapping("/lote")
    public ResponseEntity<?> eliminarSeleccionadas(@RequestBody List<Long> ids, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        if (ids == null || ids.isEmpty()) {
            return ResponseEntity.badRequest().body("Selecciona al menos una notificación");
        }

        List<Notificacion> encontradas = notificacionRepository.findAllById(ids);
        for (Notificacion n : encontradas) {
            auth.exigirAccesoLocal(sesion, n.getIdLocal());
        }

        notificacionRepository.deleteAll(encontradas);
        return ResponseEntity.ok(Map.of("mensaje", "Notificaciones eliminadas"));
    }
}