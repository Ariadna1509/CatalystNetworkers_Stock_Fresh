package com.stockfresh.stockfreshweb.controller;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;

import com.stockfresh.stockfreshweb.security.AutorizacionService;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/soporte")
public class SoporteChatController {

    private static final DateTimeFormatter HORA_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final SimpMessagingTemplate messagingTemplate;
    private final AutorizacionService auth;

    // Historial en memoria por idLocatario
    private final Map<String, List<MensajeChat>> conversaciones = new ConcurrentHashMap<>();
    private final Map<String, String> nombresLocatarios = new ConcurrentHashMap<>();

    public record MensajeChat(
        String idLocatario,
        String nombreLocatario,
        String remitenteRol,
        String remitenteNombre,
        String texto,
        String hora
    ) {}

    public record EnviarChatRequest(
        String idLocatarioDestino,
        String texto
    ) {}

    public SoporteChatController(SimpMessagingTemplate messagingTemplate, AutorizacionService auth) {
        this.messagingTemplate = messagingTemplate;
        this.auth = auth;
    }

    @GetMapping("/historial")
    public ResponseEntity<?> historial(HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        if (AutorizacionService.ROL_LOCATARIO.equals(rol)) {
            String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
            String nom = String.valueOf(sesion.getAttribute("nombre"));
            nombresLocatarios.put(idLoc, nom);
            return ResponseEntity.ok(Map.of(
                "idLocatario", idLoc,
                "mensajes", conversaciones.getOrDefault(idLoc, List.of())
            ));
        }

        // Administrador: devuelve todas las conversaciones activas
        Map<String, Object> todas = new LinkedHashMap<>();
        conversaciones.forEach((idLoc, msgs) -> {
            todas.put(idLoc, Map.of(
                "idLocatario", idLoc,
                "nombreLocatario", nombresLocatarios.getOrDefault(idLoc, idLoc),
                "mensajes", msgs
            ));
        });
        return ResponseEntity.ok(Map.of("conversaciones", todas));
    }

    /** Endpoint REST + difusión STOMP para enviar mensajes de soporte con validación de sesión. */
    @PostMapping("/enviar")
    public ResponseEntity<?> enviar(@RequestBody EnviarChatRequest req, HttpSession sesion) {
        String rol = auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        if (req == null || req.texto() == null || req.texto().isBlank()) {
            return ResponseEntity.badRequest().body("Escribe un mensaje");
        }

        String textoLimpio = req.texto().trim();
        String remitenteNombre = String.valueOf(sesion.getAttribute("nombre"));
        String idLocatarioCanal;
        String nombreLocatarioCanal;

        if (AutorizacionService.ROL_LOCATARIO.equals(rol)) {
            idLocatarioCanal = String.valueOf(sesion.getAttribute("idLocatario"));
            nombreLocatarioCanal = remitenteNombre;
            nombresLocatarios.put(idLocatarioCanal, nombreLocatarioCanal);
        } else {
            if (req.idLocatarioDestino() == null || req.idLocatarioDestino().isBlank()) {
                return ResponseEntity.badRequest().body("Selecciona un locatario para responder");
            }
            idLocatarioCanal = req.idLocatarioDestino().trim();
            nombreLocatarioCanal = nombresLocatarios.getOrDefault(idLocatarioCanal, idLocatarioCanal);
        }

        MensajeChat msg = new MensajeChat(
            idLocatarioCanal,
            nombreLocatarioCanal,
            rol,
            remitenteNombre,
            textoLimpio,
            LocalTime.now().format(HORA_FMT)
        );

        conversaciones.computeIfAbsent(idLocatarioCanal, k -> new CopyOnWriteArrayList<>()).add(msg);

        messagingTemplate.convertAndSend("/topic/soporte/" + idLocatarioCanal, msg);
        messagingTemplate.convertAndSend("/topic/admin/soporte", msg);

        return ResponseEntity.ok(msg);
    }

    @MessageMapping("/soporte.ping")
    public void ping(@Payload(required = false) String payload) {
        // Mantiene activo el mapping STOMP si el cliente envía frames a /app
    }
}