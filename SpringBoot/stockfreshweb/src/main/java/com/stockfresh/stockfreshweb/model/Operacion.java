package com.stockfresh.stockfreshweb.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import jakarta.persistence.*;

@Entity
@Table(name = "OPERACION")
public class Operacion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "idFichaje")
    private Long idFichaje;

    @Column(name = "idTurno", nullable = false)
    private Long idTurno;

    @Column(name = "idCaja", nullable = false)
    private Long idCaja;

    @Column(name = "idLocal", nullable = false)
    private Long idLocal;

    @Column(name = "fecha", nullable = false)
    private LocalDate fecha;

    @Column(name = "horaApertura", nullable = false)
    private LocalTime horaApertura;

    @Column(name = "horaCierre")
    private LocalTime horaCierre;

    @Column(name = "fondoInicial", nullable = false)
    private BigDecimal fondoInicial = BigDecimal.ZERO;

    @Column(name = "fondoFinal")
    private BigDecimal fondoFinal;

    @Column(name = "numTransaccion", nullable = false)
    private Integer numTransaccion = 0;

    @Column(name = "efectivo", nullable = false)
    private BigDecimal efectivo = BigDecimal.ZERO;

    @Column(name = "transferencia", nullable = false)
    private BigDecimal transferencia = BigDecimal.ZERO;

    public Long getIdFichaje() { return idFichaje; }
    public void setIdFichaje(Long idFichaje) { this.idFichaje = idFichaje; }
    public Long getIdTurno() { return idTurno; }
    public void setIdTurno(Long idTurno) { this.idTurno = idTurno; }
    public Long getIdCaja() { return idCaja; }
    public void setIdCaja(Long idCaja) { this.idCaja = idCaja; }
    public Long getIdLocal() { return idLocal; }
    public void setIdLocal(Long idLocal) { this.idLocal = idLocal; }
    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }
    public LocalTime getHoraApertura() { return horaApertura; }
    public void setHoraApertura(LocalTime horaApertura) { this.horaApertura = horaApertura; }
    public LocalTime getHoraCierre() { return horaCierre; }
    public void setHoraCierre(LocalTime horaCierre) { this.horaCierre = horaCierre; }
    public BigDecimal getFondoInicial() { return fondoInicial; }
    public void setFondoInicial(BigDecimal fondoInicial) { this.fondoInicial = fondoInicial; }
    public BigDecimal getFondoFinal() { return fondoFinal; }
    public void setFondoFinal(BigDecimal fondoFinal) { this.fondoFinal = fondoFinal; }
    public Integer getNumTransaccion() { return numTransaccion; }
    public void setNumTransaccion(Integer numTransaccion) { this.numTransaccion = numTransaccion; }
    public BigDecimal getEfectivo() { return efectivo; }
    public void setEfectivo(BigDecimal efectivo) { this.efectivo = efectivo; }
    public BigDecimal getTransferencia() { return transferencia; }
    public void setTransferencia(BigDecimal transferencia) { this.transferencia = transferencia; }
}