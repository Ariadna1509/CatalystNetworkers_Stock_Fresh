package com.stockfresh.stockfreshweb.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import com.stockfresh.stockfreshweb.model.Administrador;
import com.stockfresh.stockfreshweb.repository.AdministradorRepository;

@Component
public class AdminSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminSeeder.class);

    private final AdministradorRepository administradorRepository;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Value("${app.admin.seed.usuario:}")
    private String seedUsuario;

    @Value("${app.admin.seed.contrasena:}")
    private String seedContrasena;

    @Value("${app.admin.seed.nombre:Administrador Principal}")
    private String seedNombre;

    @Value("${app.admin.seed.correo:}")
    private String seedCorreo;

    public AdminSeeder(AdministradorRepository administradorRepository) {
        this.administradorRepository = administradorRepository;
    }

    @Override
    public void run(String... args) {
        if (seedUsuario == null || seedUsuario.isBlank()
            || seedContrasena == null || seedContrasena.isBlank()) {
            return;
        }

        String usuarioLimpio = seedUsuario.trim();
        if (administradorRepository.existsByUsuario(usuarioLimpio)) {
            return;
        }

        Administrador admin = new Administrador();
        admin.setUsuario(usuarioLimpio);
        admin.setContrasena(passwordEncoder.encode(seedContrasena.trim()));
        admin.setNombre(seedNombre != null && !seedNombre.isBlank() ? seedNombre.trim() : "Administrador Principal");
        admin.setCorreoElectronico(seedCorreo != null && !seedCorreo.isBlank() ? seedCorreo.trim() : null);
        admin.setActivo(true);

        administradorRepository.save(admin);
        log.info("Administrador inicial sembrado con usuario '{}'.", usuarioLimpio);
    }
}