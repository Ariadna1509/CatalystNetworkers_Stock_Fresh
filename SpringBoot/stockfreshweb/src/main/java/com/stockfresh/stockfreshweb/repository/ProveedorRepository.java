package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Proveedor;

public interface ProveedorRepository extends JpaRepository<Proveedor, Long>
{
    List<Proveedor> findByIdProveedor(Long idProveedor);
}
