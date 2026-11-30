package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Categoria;

public interface CategoriaRepository extends JpaRepository<Categoria, Long> {
    List<Categoria> findByIdCategoria(Long idCategoria);
}