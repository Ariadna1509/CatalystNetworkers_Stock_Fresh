package com.stockfresh.stockfreshweb.controller;

import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Categoria;
import com.stockfresh.stockfreshweb.repository.CategoriaRepository;

@RestController 
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/categorias")
public class CategoriaController {

    private final CategoriaRepository categoriaRepository;

    public CategoriaController(CategoriaRepository categoriaRepository) {
        this.categoriaRepository = categoriaRepository;
    }

    @GetMapping
    public List<Categoria> listar() {
        return categoriaRepository.findAll();
    } 
}