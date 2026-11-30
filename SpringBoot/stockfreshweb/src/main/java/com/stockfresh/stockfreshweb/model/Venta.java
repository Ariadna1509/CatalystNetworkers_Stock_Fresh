package com.stockfresh.stockfreshweb.model;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import jakarta.persistence.*;

@Entity
@Table(name = "VENTA")
public class Venta {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "idVenta")
    private Long idVenta;

    @Column(name = "idFichaje", nullable = false)
    private Long idFichaje;

    @Column(name = "idCajaCobro", nullable = false)
    private Long idCajaCobro;

    @Column(name = "idLocalCliente")
    private Long idLocalCliente;

    @Column(name = "idTipoPago", nullable = false)
    private Long idTipoPago;

    @Column(name = "fecha", nullable = false)
    private LocalDate fecha;

    @Column(name = "hora", nullable = false)
    private LocalTime hora;

    @Column(name = "montoTotal", nullable = false)
    private BigDecimal montoTotal = BigDecimal.ZERO;

    public Long getIdVenta() { return idVenta; }
    public void setIdVenta(Long idVenta) { this.idVenta = idVenta; }
    public Long getIdFichaje() { return idFichaje; }
    public void setIdFichaje(Long idFichaje) { this.idFichaje = idFichaje; }
    public Long getIdCajaCobro() { return idCajaCobro; }
    public void setIdCajaCobro(Long idCajaCobro) { this.idCajaCobro = idCajaCobro; }
    public Long getIdLocalCliente() { return idLocalCliente; }
    public void setIdLocalCliente(Long idLocalCliente) { this.idLocalCliente = idLocalCliente; }
    public Long getIdTipoPago() { return idTipoPago; }
    public void setIdTipoPago(Long idTipoPago) { this.idTipoPago = idTipoPago; }
    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }
    public LocalTime getHora() { return hora; }
    public void setHora(LocalTime hora) { this.hora = hora; }
    public BigDecimal getMontoTotal() { return montoTotal; }
    public void setMontoTotal(BigDecimal montoTotal) { this.montoTotal = montoTotal; }
}