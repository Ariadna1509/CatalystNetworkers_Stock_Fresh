package com.stockfresh.stockfreshweb.controller;

import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Proveedor;
import com.stockfresh.stockfreshweb.repository.ProveedorRepository;
import com.stockfresh.stockfreshweb.security.AutorizacionService;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/proveedores")
public class ProveedorController {

    private final ProveedorRepository proveedorRepository;
    private final AutorizacionService auth;

    public ProveedorController(ProveedorRepository proveedorRepository, AutorizacionService auth) {
        this.proveedorRepository = proveedorRepository;
        this.auth = auth;
    }

    @GetMapping
    public List<Proveedor> listar(HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);
        return proveedorRepository.findAll();
    }
}