package com.stockfresh.stockfreshweb.model;

import java.time.LocalDateTime;
import jakarta.persistence.*;

@Entity
@Table(name = "NOTIFICACION")
public class Notificacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "idNotificacion")
    private Long idNotificacion;

    @Column(name = "idLocal", nullable = false)
    private Long idLocal;

    @Column(name = "mensaje", nullable = false, columnDefinition = "TEXT")
    private String mensaje;

    @Column(name = "fechaHora", nullable = false)
    private LocalDateTime fechaHora = LocalDateTime.now();

    @Column(name = "leida", nullable = false)
    private Boolean leida = false;

    public Notificacion() {}

    public Notificacion(Long idLocal, String mensaje) {
        this.idLocal = idLocal;
        this.mensaje = mensaje;
        this.fechaHora = LocalDateTime.now();
        this.leida = false;
    }

    public Long getIdNotificacion() { return idNotificacion; }
    public void setIdNotificacion(Long idNotificacion) { this.idNotificacion = idNotificacion; }

    public Long getIdLocal() { return idLocal; }
    public void setIdLocal(Long idLocal) { this.idLocal = idLocal; }

    public String getMensaje() { return mensaje; }
    public void setMensaje(String mensaje) { this.mensaje = mensaje; }

    public LocalDateTime getFechaHora() { return fechaHora; }
    public void setFechaHora(LocalDateTime fechaHora) { this.fechaHora = fechaHora; }

    public Boolean getLeida() { return leida; }
    public void setLeida(Boolean leida) { this.leida = leida; }
}