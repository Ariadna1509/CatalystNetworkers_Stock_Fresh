package com.stockfresh.stockfreshweb.controller;

import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Local;
import com.stockfresh.stockfreshweb.model.Notificacion;
import com.stockfresh.stockfreshweb.repository.LocalRepository;
import com.stockfresh.stockfreshweb.repository.NotificacionRepository;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/notificaciones")
public class NotificacionController {

    private final NotificacionRepository notificacionRepository;
    private final LocalRepository localRepository;

    public NotificacionController(NotificacionRepository notificacionRepository,
                                  LocalRepository localRepository) {
        this.notificacionRepository = notificacionRepository;
        this.localRepository = localRepository;
    }

    @GetMapping("/local/{idLocal}")
    public ResponseEntity<?> listarPorLocal(@PathVariable Long idLocal, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) {
            return ResponseEntity.status(401).body("Inicia sesión");
        }

        Local local = localRepository.findById(idLocal).orElse(null);
        if (local == null) {
            return ResponseEntity.status(404).body("Local no localizado");
        }
        if (!idSesion.toString().equals(local.getIdLocatario())) {
            return ResponseEntity.status(403).body("Ese local no es tuyo");
        }

        return ResponseEntity.ok(notificacionRepository.findByIdLocalOrderByFechaHoraDesc(idLocal));
    }

    @DeleteMapping("/lote")
    public ResponseEntity<?> eliminarSeleccionadas(@RequestBody List<Long> ids, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) {
            return ResponseEntity.status(401).body("Inicia sesión");
        }
        if (ids == null || ids.isEmpty()) {
            return ResponseEntity.badRequest().body("Selecciona al menos una notificación");
        }

        List<Notificacion> encontradas = notificacionRepository.findAllById(ids);
        for (Notificacion n : encontradas) {
            Local local = localRepository.findById(n.getIdLocal()).orElse(null);
            if (local == null || !idSesion.toString().equals(local.getIdLocatario())) {
                return ResponseEntity.status(403).body("No tienes permiso para eliminar estas notificaciones");
            }
        }

        notificacionRepository.deleteAll(encontradas);
        return ResponseEntity.ok(Map.of("mensaje", "Notificaciones eliminadas"));
    }
}