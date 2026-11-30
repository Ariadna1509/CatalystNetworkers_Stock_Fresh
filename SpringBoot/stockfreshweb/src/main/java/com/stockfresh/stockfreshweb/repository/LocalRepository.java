package com.stockfresh.stockfreshweb.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.stockfresh.stockfreshweb.model.Local;

public interface LocalRepository extends JpaRepository<Local, Long> {
    List<Local> findByIdLocatario(String idLocatario);
} 