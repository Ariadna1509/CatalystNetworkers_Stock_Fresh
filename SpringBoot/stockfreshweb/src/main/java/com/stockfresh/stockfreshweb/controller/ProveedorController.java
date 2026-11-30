package com.stockfresh.stockfreshweb.controller;

import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Proveedor;
import com.stockfresh.stockfreshweb.repository.ProveedorRepository;

@RestController 
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/proveedores")
public class ProveedorController {

    private final ProveedorRepository proveedorRepository;

    public ProveedorController(ProveedorRepository proveedorRepository) {
        this.proveedorRepository = proveedorRepository;
    }

    @GetMapping
    public List<Proveedor> listar() {
        return proveedorRepository.findAll();
    }
}