package com.stockfresh.stockfreshweb.repository;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.DetalleVenta;

public interface DetalleVentaRepository extends JpaRepository<DetalleVenta, Long> {
    List<DetalleVenta> findByIdVenta(Long idVenta);
    void deleteByIdVenta(Long idVenta);
}