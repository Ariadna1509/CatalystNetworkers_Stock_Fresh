package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Producto;

public interface ProductoRepository extends JpaRepository<Producto, Long> {

    // Todos los productos de un local
    List<Producto> findByIdLocal(Long idLocal);

    // Productos de un local filtrados por categoría
    List<Producto> findByIdLocalAndIdCategoria(Long idLocal, Long idCategoria);

    // Evitar nombres duplicados dentro del mismo local
    boolean existsByIdLocalAndNombre(Long idLocal, String nombre);
}