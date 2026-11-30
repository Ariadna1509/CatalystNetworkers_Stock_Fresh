package com.stockfresh.stockfreshweb.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity 
@Table (name = "PROVEEDOR")
public class Proveedor {
    @Id 
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column (name = "idProveedor")
    private Long idProveedor;

    @Column (name = "nombre", nullable = false, length = 100)
    private String nombre;

    public Long getIdProveedor() {
        return idProveedor;
    }

    public void setIdProveedor(Long idProveedor) {
        this.idProveedor = idProveedor;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }
}
