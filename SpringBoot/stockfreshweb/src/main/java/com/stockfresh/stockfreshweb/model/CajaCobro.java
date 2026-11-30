package com.stockfresh.stockfreshweb.model;

import java.time.LocalDateTime;

import jakarta.persistence.*;

@Entity
@Table(name = "CAJA_COBRO")
public class CajaCobro {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "idCajaCobro")
    private Long idCajaCobro;

    @Column(name = "idLocal", nullable = false)
    private Long idLocal;

    @Column(name = "idLocatario", nullable = false)
    private String idLocatario;

    @Column(name = "usuario", nullable = false, unique = true)
    private String usuario;

    @Column(name = "nombre", nullable = false)
    private String nombre;

    @Column(name = "contrasena", nullable = false)
    private String contrasena;

    @Column(name = "estado", nullable = false)
    private String estado = "DESCONECTADA";

    @Column(name = "status", nullable = false)
    private String status = "Inactiva";

    @Column(name = "fechaSolicitud")
    private LocalDateTime fechaSolicitud;

    public LocalDateTime getFechaSolicitud() { return fechaSolicitud; }
    public void setFechaSolicitud(LocalDateTime fechaSolicitud) { this.fechaSolicitud = fechaSolicitud; }
    public Long getIdCajaCobro() { return idCajaCobro; }
    public void setIdCajaCobro(Long idCajaCobro) { this.idCajaCobro = idCajaCobro; }
    public Long getIdLocal() { return idLocal; }
    public void setIdLocal(Long idLocal) { this.idLocal = idLocal; }
    public String getIdLocatario() { return idLocatario; }
    public void setIdLocatario(String idLocatario) { this.idLocatario = idLocatario; }
    public String getUsuario() { return usuario; }
    public void setUsuario(String usuario) { this.usuario = usuario; }
    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }
    public String getContrasena() { return contrasena; }
    public void setContrasena(String contrasena) { this.contrasena = contrasena; }
    public String getEstado() { return estado; }
    public void setEstado(String estado) { this.estado = estado; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}