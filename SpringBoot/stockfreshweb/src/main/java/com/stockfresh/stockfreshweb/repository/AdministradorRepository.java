package com.stockfresh.stockfreshweb.repository;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Administrador;

public interface AdministradorRepository extends JpaRepository<Administrador, Long> {
    Optional<Administrador> findByUsuario(String usuario);
    boolean existsByUsuario(String usuario);
}