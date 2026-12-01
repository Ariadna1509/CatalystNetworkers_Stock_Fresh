package com.stockfresh.stockfreshweb.controller;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.Notificacion;
import com.stockfresh.stockfreshweb.model.Producto;
import com.stockfresh.stockfreshweb.repository.NotificacionRepository;
import com.stockfresh.stockfreshweb.repository.ProductoRepository;
import com.stockfresh.stockfreshweb.security.AutorizacionService;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/productos")
public class ProductoController {

    private final ProductoRepository productoRepository;
    private final NotificacionRepository notificacionRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final AutorizacionService auth;

    public record RegistroProductoRequest(
        Long idLocal,
        Long idCategoria,
        String nombre,
        BigDecimal precio,
        BigDecimal stock,
        String icon
    ) {}

    public record EditarProductoRequest(
        Long idCategoria,
        String nombre,
        BigDecimal precio,
        BigDecimal stock,
        String icon
    ) {}

    public ProductoController(ProductoRepository productoRepository,
                              NotificacionRepository notificacionRepository,
                              SimpMessagingTemplate messagingTemplate,
                              AutorizacionService auth) {
        this.productoRepository = productoRepository;
        this.notificacionRepository = notificacionRepository;
        this.messagingTemplate = messagingTemplate;
        this.auth = auth;
    }

    @PostMapping("/registroProductoNuevo")
    public ResponseEntity<?> registrarProductoNuevo(@RequestBody RegistroProductoRequest datos,
                                                    HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        if (datos.idLocal() == null || datos.idCategoria() == null
            || vacio(datos.nombre()) || datos.precio() == null
            || datos.stock() == null) {
            return ResponseEntity.badRequest().body("Completa los datos");
        }

        if (datos.precio().signum() <= 0 || datos.stock().signum() < 0) {
            return ResponseEntity.badRequest().body("Precio o stock inválido");
        }

        auth.exigirAccesoLocal(sesion, datos.idLocal());

        String nombreLimpio = datos.nombre().trim();
        if (productoRepository.existsByIdLocalAndNombre(datos.idLocal(), nombreLimpio)) {
            return ResponseEntity.status(409).body("Ya existe un producto con ese nombre en tu local");
        }

        Producto nuevo = new Producto();
        nuevo.setIdLocal(datos.idLocal());
        nuevo.setIdCategoria(datos.idCategoria());
        nuevo.setNombre(nombreLimpio);
        nuevo.setPrecio(datos.precio());
        nuevo.setStock(datos.stock());
        nuevo.setIcon(datos.icon());

        try {
            productoRepository.save(nuevo);
            verificarStockBajo(nuevo);
            notificarCatalogoLocal(nuevo.getIdLocal());
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("No se pudo guardar el producto");
        }

        return ResponseEntity.ok(Map.of("mensaje", "Registro exitoso"));
    }

    /** Solo lectura: permitido para Locatario, Administrador y Caja (para vender). */
    @GetMapping("/local/{idLocal}")
    public ResponseEntity<?> listarPorLocal(@PathVariable Long idLocal, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN, AutorizacionService.ROL_CAJA);
        auth.exigirAccesoLocal(sesion, idLocal);

        return ResponseEntity.ok(productoRepository.findByIdLocal(idLocal));
    }

    @DeleteMapping("/{idProducto}")
    public ResponseEntity<?> eliminarProducto(@PathVariable Long idProducto, HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        Producto producto = productoRepository.findById(idProducto).orElse(null);
        if (producto == null) {
            return ResponseEntity.status(404).body("Producto no encontrado");
        }

        Long idLocal = producto.getIdLocal();
        auth.exigirAccesoLocal(sesion, idLocal);

        try {
            productoRepository.delete(producto);
            notificarCatalogoLocal(idLocal);
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("No se puede eliminar: el producto ya tiene movimientos registrados");
        }

        return ResponseEntity.ok(Map.of("mensaje", "Producto eliminado"));
    }

    @PutMapping("/{idProducto}")
    public ResponseEntity<?> editarProducto(@PathVariable Long idProducto,
                                            @RequestBody EditarProductoRequest datos,
                                            HttpSession sesion) {
        auth.exigirRol(sesion, AutorizacionService.ROL_LOCATARIO, AutorizacionService.ROL_ADMIN);

        if (datos.idCategoria() == null || vacio(datos.nombre())
            || datos.precio() == null || datos.stock() == null) {
            return ResponseEntity.badRequest().body("Completa todos los campos obligatorios");
        }

        if (datos.precio().signum() <= 0 || datos.stock().signum() < 0) {
            return ResponseEntity.badRequest().body("Precio o stock inválido");
        }

        Producto producto = productoRepository.findById(idProducto).orElse(null);
        if (producto == null) {
            return ResponseEntity.status(404).body("Producto no encontrado");
        }

        auth.exigirAccesoLocal(sesion, producto.getIdLocal());

        String nombreLimpio = datos.nombre().trim();
        if (!producto.getNombre().equalsIgnoreCase(nombreLimpio)
            && productoRepository.existsByIdLocalAndNombre(producto.getIdLocal(), nombreLimpio)) {
            return ResponseEntity.status(409).body("Ya existe otro producto con ese nombre en tu local");
        }

        producto.setIdCategoria(datos.idCategoria());
        producto.setNombre(nombreLimpio);
        producto.setPrecio(datos.precio());
        producto.setStock(datos.stock());
        if (!vacio(datos.icon())) {
            producto.setIcon(datos.icon());
        }

        try {
            productoRepository.save(producto);
            verificarStockBajo(producto);
            notificarCatalogoLocal(producto.getIdLocal());
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.status(409).body("No se pudieron guardar los cambios");
        }

        return ResponseEntity.ok(Map.of("mensaje", "Producto actualizado"));
    }

    private void notificarCatalogoLocal(Long idLocal) {
        if (idLocal != null) {
            messagingTemplate.convertAndSend("/topic/local/" + idLocal + "/productos", "PRODUCTOS_ACTUALIZADOS");
        }
    }

    private void verificarStockBajo(Producto p) {
        if (p.getStock() == null) return;
        String icono = vacio(p.getIcon()) ? "⚠️" : p.getIcon();

        if (p.getStock().signum() == 0) {
            notificacionRepository.save(
                new Notificacion(p.getIdLocal(), icono + " Tienes 0 stock de " + p.getNombre() + "!")
            );
        } else if (p.getStock().compareTo(new BigDecimal("5")) <= 0) {
            notificacionRepository.save(
                new Notificacion(p.getIdLocal(), icono + " Ya no queda tanto stock de " + p.getNombre() + "!")
            );
        }
    }

    private boolean vacio(String texto) {
        return texto == null || texto.isBlank();
    }
}