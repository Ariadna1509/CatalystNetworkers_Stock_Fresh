package com.stockfresh.stockfreshweb.repository;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Venta;

public interface VentaRepository extends JpaRepository<Venta, Long> {
    List<Venta> findByIdCajaCobroOrderByIdVentaDesc(Long idCajaCobro);
}