package com.stockfresh.stockfreshweb.model;
import jakarta.persistence.*;

@Entity
@Table(name = "TIPO_PAGO")
public class TipoPago {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "idTipoPago")
    private Long idTipoPago;

    @Column(name = "nombre", nullable = false)
    private String nombre;

    public Long getIdTipoPago() { return idTipoPago; }
    public void setIdTipoPago(Long idTipoPago) { this.idTipoPago = idTipoPago; }
    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }
}