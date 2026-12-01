package com.stockfresh.stockfreshweb.repository;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Operacion;

public interface OperacionRepository extends JpaRepository<Operacion, Long> {
    Optional<Operacion> findFirstByIdLocalAndHoraCierreIsNullOrderByIdFichajeDesc(Long idLocal);
    Optional<Operacion> findFirstByIdCajaAndHoraCierreIsNullOrderByIdFichajeDesc(Long idCaja);
}