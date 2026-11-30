package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Notificacion;

public interface NotificacionRepository extends JpaRepository<Notificacion, Long> {
    List<Notificacion> findByIdLocalOrderByFechaHoraDesc(Long idLocal);
}