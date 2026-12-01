package com.stockfresh.stockfreshweb.security;

import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.stockfresh.stockfreshweb.model.CajaCobro;
import com.stockfresh.stockfreshweb.model.Local;
import com.stockfresh.stockfreshweb.repository.LocalRepository;

import jakarta.servlet.http.HttpSession;

@Service
public class AutorizacionService {

    public static final String ROL_ADMIN = "Administrador";
    public static final String ROL_LOCATARIO = "Locatario";
    public static final String ROL_CAJA = "Caja";

    private final LocalRepository localRepository;

    public AutorizacionService(LocalRepository localRepository) {
        this.localRepository = localRepository;
    }

    public String obtenerRol(HttpSession sesion) {
        if (sesion == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Inicia sesión");
        }
        Object rol = sesion.getAttribute("rol");
        if (rol == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Inicia sesión");
        }
        return rol.toString();
    }

    public String exigirRol(HttpSession sesion, String... rolesPermitidos) {
        String rol = obtenerRol(sesion);
        Set<String> permitidos = Set.of(rolesPermitidos);
        if (!permitidos.contains(rol)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu rol no tiene permiso para realizar esta acción");
        }
        return rol;
    }

    public boolean esAdmin(HttpSession sesion) {
        return ROL_ADMIN.equals(obtenerRol(sesion));
    }

    public boolean esLocatario(HttpSession sesion) {
        return ROL_LOCATARIO.equals(obtenerRol(sesion));
    }

    public boolean esCaja(HttpSession sesion) {
        return ROL_CAJA.equals(obtenerRol(sesion));
    }

    /** Devuelve el identificador del usuario autenticado como String según su rol. */
    public String obtenerIdUsuario(HttpSession sesion) {
        String rol = obtenerRol(sesion);
        return switch (rol) {
            case ROL_ADMIN -> String.valueOf(sesion.getAttribute("idAdmin"));
            case ROL_LOCATARIO -> String.valueOf(sesion.getAttribute("idLocatario"));
            case ROL_CAJA -> String.valueOf(sesion.getAttribute("idCajaCobro"));
            default -> throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión inválida");
        };
    }

    /** Verifica que el local exista y que la sesión actual pueda operar sobre él. */
    public Local exigirAccesoLocal(HttpSession sesion, Long idLocal) {
        String rol = obtenerRol(sesion);
        if (idLocal == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes indicar el local");
        }
        Local local = localRepository.findById(idLocal)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local no localizado"));

        if (ROL_ADMIN.equals(rol)) {
            return local;
        }
        if (ROL_LOCATARIO.equals(rol)) {
            Object idLoc = sesion.getAttribute("idLocatario");
            if (idLoc != null && idLoc.toString().equals(local.getIdLocatario())) {
                return local;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ese local no es tuyo");
        }
        if (ROL_CAJA.equals(rol)) {
            Object idLocalCaja = sesion.getAttribute("idLocal");
            if (idLocal.equals(idLocalCaja)) {
                return local;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permiso sobre este local");
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acceso denegado");
    }

    /** Verifica permisos sobre una caja específica según el rol en sesión. */
    public void exigirAccesoCaja(HttpSession sesion, CajaCobro caja) {
        String rol = obtenerRol(sesion);
        if (caja == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Caja no encontrada");
        }
        if (ROL_ADMIN.equals(rol)) {
            return;
        }
        if (ROL_LOCATARIO.equals(rol)) {
            Object idLoc = sesion.getAttribute("idLocatario");
            if (idLoc != null && idLoc.toString().equals(caja.getIdLocatario())) {
                return;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permisos sobre esta caja");
        }
        if (ROL_CAJA.equals(rol)) {
            Object idCajaSesion = sesion.getAttribute("idCajaCobro");
            if (caja.getIdCajaCobro().equals(idCajaSesion)) {
                return;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes operar tu propia caja");
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acceso denegado");
    }

    /**
     * Resuelve el idLocal efectivo sin confiar ciegamente en el cliente:
     * - Caja: siempre su idLocal de sesión.
     * - Locatario: el indicado si es suyo, o su primer local si viene nulo.
     * - Administrador: exige idLocal explícito.
     */
    public Long resolverIdLocal(HttpSession sesion, Long idLocalSolicitado) {
        String rol = obtenerRol(sesion);
        if (ROL_CAJA.equals(rol)) {
            Long idLocalSesion = (Long) sesion.getAttribute("idLocal");
            if (idLocalSesion == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión de caja sin local asignado");
            }
            if (idLocalSolicitado != null && !idLocalSesion.equals(idLocalSolicitado)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes operar en otro local");
            }
            return idLocalSesion;
        }
        if (ROL_LOCATARIO.equals(rol)) {
            if (idLocalSolicitado != null) {
                return exigirAccesoLocal(sesion, idLocalSolicitado).getIdLocal();
            }
            String idLoc = String.valueOf(sesion.getAttribute("idLocatario"));
            List<Local> locales = localRepository.findByIdLocatario(idLoc);
            if (locales.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Primero registra un local");
            }
            return locales.get(0).getIdLocal();
        }
        if (ROL_ADMIN.equals(rol)) {
            if (idLocalSolicitado == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El administrador debe indicar idLocal");
            }
            return exigirAccesoLocal(sesion, idLocalSolicitado).getIdLocal();
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acceso denegado");
    }
}