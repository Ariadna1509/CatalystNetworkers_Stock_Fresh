package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.stockfresh.stockfreshweb.model.CajaCobro;

public interface CajaCobroRepository extends JpaRepository<CajaCobro, Long> {
    List<CajaCobro> findByIdLocal(Long idLocal);
    Optional<CajaCobro> findByUsuario(String usuario);
    List<CajaCobro> findByIdLocatarioAndEstado(String idLocatario, String estado);
}