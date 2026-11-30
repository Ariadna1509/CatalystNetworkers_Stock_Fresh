package com.stockfresh.stockfreshweb.controller;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import com.stockfresh.stockfreshweb.model.*;
import com.stockfresh.stockfreshweb.repository.*;
import jakarta.servlet.http.HttpSession;

@RestController
@CrossOrigin(origins = {"http://localhost:5500", "http://127.0.0.1:5500"}, allowCredentials = "true")
@RequestMapping("/api/ventas")
public class VentaController {

    private final VentaRepository ventaRepository;
    private final DetalleVentaRepository detalleRepository;
    private final ProductoRepository productoRepository;
    private final OperacionRepository operacionRepository;
    private final CajaCobroRepository cajaRepository;
    private final LocalRepository localRepository;
    private final NotificacionRepository notificacionRepository;

    public record ItemVentaRequest(Long idProducto, BigDecimal cantidad) {}
    public record VentaRequest(
        Long idLocal,
        Long idTipoPago,
        Boolean conImpuestos,
        List<ItemVentaRequest> items
    ) {}

    public VentaController(VentaRepository ventaRepository,
                           DetalleVentaRepository detalleRepository,
                           ProductoRepository productoRepository,
                           OperacionRepository operacionRepository,
                           CajaCobroRepository cajaRepository,
                           LocalRepository localRepository,
                           NotificacionRepository notificacionRepository) {
        this.ventaRepository = ventaRepository;
        this.detalleRepository = detalleRepository;
        this.productoRepository = productoRepository;
        this.operacionRepository = operacionRepository;
        this.cajaRepository = cajaRepository;
        this.localRepository = localRepository;
        this.notificacionRepository = notificacionRepository;
    }

    @GetMapping("/local/{idLocal}")
    public ResponseEntity<?> listarVentasPorLocal(@PathVariable Long idLocal, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión");

        Local local = localRepository.findById(idLocal).orElse(null);
        if (local == null || !idSesion.toString().equals(local.getIdLocatario())) {
            return ResponseEntity.status(403).body("Ese local no es tuyo");
        }

        List<CajaCobro> cajas = cajaRepository.findByIdLocal(idLocal);
        List<Map<String, Object>> resultado = new ArrayList<>();

        for (CajaCobro c : cajas) {
            List<Venta> ventas = ventaRepository.findByIdCajaCobroOrderByIdVentaDesc(c.getIdCajaCobro());
            for (Venta v : ventas) {
                List<DetalleVenta> detalles = detalleRepository.findByIdVenta(v.getIdVenta());
                List<Map<String, Object>> itemsDto = new ArrayList<>();

                for (DetalleVenta d : detalles) {
                    Producto p = productoRepository.findById(d.getIdProducto()).orElse(null);
                    Map<String, Object> itemMap = new LinkedHashMap<>();
                    itemMap.put("idProducto", d.getIdProducto());
                    itemMap.put("nombre", p != null ? p.getNombre() : "Producto #" + d.getIdProducto());
                    itemMap.put("icon", (p != null && p.getIcon() != null) ? p.getIcon() : "📦");
                    itemMap.put("cantidad", d.getCantidad());
                    itemMap.put("precioUnitario", d.getPrecioUnitario());
                    itemMap.put("subtotal", d.getSubtotal());
                    itemsDto.add(itemMap);
                }

                Map<String, Object> dto = new LinkedHashMap<>();
                dto.put("idVenta", v.getIdVenta());
                dto.put("fecha", v.getFecha().toString());
                dto.put("hora", v.getHora().toString());
                dto.put("idTipoPago", v.getIdTipoPago());
                dto.put("montoTotal", v.getMontoTotal());
                dto.put("cajaNombre", c.getNombre());
                dto.put("items", itemsDto);
                resultado.add(dto);
            }
        }

        resultado.sort((a, b) -> Long.compare((Long) b.get("idVenta"), (Long) a.get("idVenta")));
        return ResponseEntity.ok(resultado);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> registrarVenta(@RequestBody VentaRequest datos, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión");

        if (datos.idLocal() == null || datos.items() == null || datos.items().isEmpty()) {
            return ResponseEntity.badRequest().body("Agrega al menos un producto a la venta");
        }

        Local local = localRepository.findById(datos.idLocal()).orElse(null);
        if (local == null || !idSesion.toString().equals(local.getIdLocatario())) {
            return ResponseEntity.status(403).body("Ese local no es tuyo");
        }

        Operacion op = operacionRepository
                .findFirstByIdLocalAndHoraCierreIsNullOrderByIdFichajeDesc(datos.idLocal())
                .orElse(null);
        if (op == null) {
            return ResponseEntity.status(409).body("Debes aperturar la caja antes de registrar una venta");
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        List<DetalleVenta> nuevosDetalles = new ArrayList<>();

        for (ItemVentaRequest item : datos.items()) {
            if (item.cantidad() == null || item.cantidad().signum() <= 0) continue;

            Producto p = productoRepository.findById(item.idProducto()).orElse(null);
            if (p == null || !p.getIdLocal().equals(datos.idLocal())) {
                return ResponseEntity.status(404).body("Producto no válido");
            }
            if (p.getStock().compareTo(item.cantidad()) < 0) {
                return ResponseEntity.status(409).body("Stock insuficiente de: " + p.getNombre());
            }

            BigDecimal sub = p.getPrecio().multiply(item.cantidad());
            subtotal = subtotal.add(sub);

            p.setStock(p.getStock().subtract(item.cantidad()));
            productoRepository.save(p);
            verificarStockBajo(p);

            DetalleVenta det = new DetalleVenta();
            det.setIdProducto(p.getIdProducto());
            det.setCantidad(item.cantidad());
            det.setPrecioUnitario(p.getPrecio());
            det.setSubtotal(sub);
            nuevosDetalles.add(det);
        }

        if (nuevosDetalles.isEmpty()) {
            return ResponseEntity.badRequest().body("Selecciona cantidades mayores a 0");
        }

        BigDecimal total = Boolean.TRUE.equals(datos.conImpuestos())
                ? subtotal.multiply(new BigDecimal("1.16"))
                : subtotal;

        Long tipoPago = datos.idTipoPago() != null ? datos.idTipoPago() : 1L;

        Venta venta = new Venta();
        venta.setIdFichaje(op.getIdFichaje());
        venta.setIdCajaCobro(op.getIdCaja());
        venta.setIdTipoPago(tipoPago);
        venta.setFecha(LocalDate.now());
        venta.setHora(LocalTime.now());
        venta.setMontoTotal(total);
        ventaRepository.save(venta);

        for (DetalleVenta det : nuevosDetalles) {
            det.setIdVenta(venta.getIdVenta());
            detalleRepository.save(det);
        }

        // Actualizar operación de caja abierta
        op.setNumTransaccion(op.getNumTransaccion() + 1);
        if (tipoPago == 1L) {
            op.setEfectivo(op.getEfectivo().add(total));
        } else {
            op.setTransferencia(op.getTransferencia().add(total));
        }
        operacionRepository.save(op);

        return ResponseEntity.ok(Map.of(
            "mensaje", "Venta registrada con éxito",
            "idVenta", venta.getIdVenta(),
            "montoTotal", total
        ));
    }

    @PutMapping("/{idVenta}")
    @Transactional
    public ResponseEntity<?> modificarVenta(@PathVariable Long idVenta,
                                            @RequestBody VentaRequest datos,
                                            HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión");

        Venta venta = ventaRepository.findById(idVenta).orElse(null);
        if (venta == null) return ResponseEntity.status(404).body("Venta no encontrada");

        Operacion op = operacionRepository.findById(venta.getIdFichaje()).orElse(null);
        if (op == null) return ResponseEntity.status(404).body("Operación de caja no encontrada");

        Local local = localRepository.findById(op.getIdLocal()).orElse(null);
        if (local == null || !idSesion.toString().equals(local.getIdLocatario())) {
            return ResponseEntity.status(403).body("Sin permiso");
        }

        // 1. Devolver stock anterior y restar monto anterior de la operación
        List<DetalleVenta> anteriores = detalleRepository.findByIdVenta(idVenta);
        for (DetalleVenta ant : anteriores) {
            productoRepository.findById(ant.getIdProducto()).ifPresent(p -> {
                p.setStock(p.getStock().add(ant.getCantidad()));
                productoRepository.save(p);
            });
        }
        detalleRepository.deleteByIdVenta(idVenta);

        if (venta.getIdTipoPago() == 1L) {
            op.setEfectivo(op.getEfectivo().subtract(venta.getMontoTotal()));
        } else {
            op.setTransferencia(op.getTransferencia().subtract(venta.getMontoTotal()));
        }

        // 2. Aplicar nuevos productos y montos
        BigDecimal subtotal = BigDecimal.ZERO;
        List<DetalleVenta> nuevos = new ArrayList<>();

        for (ItemVentaRequest item : datos.items()) {
            if (item.cantidad() == null || item.cantidad().signum() <= 0) continue;

            Producto p = productoRepository.findById(item.idProducto()).orElse(null);
            if (p == null || p.getStock().compareTo(item.cantidad()) < 0) {
                throw new IllegalStateException("Stock insuficiente para modificar la venta");
            }

            BigDecimal sub = p.getPrecio().multiply(item.cantidad());
            subtotal = subtotal.add(sub);

            p.setStock(p.getStock().subtract(item.cantidad()));
            productoRepository.save(p);
            verificarStockBajo(p);

            DetalleVenta det = new DetalleVenta();
            det.setIdVenta(idVenta);
            det.setIdProducto(p.getIdProducto());
            det.setCantidad(item.cantidad());
            det.setPrecioUnitario(p.getPrecio());
            det.setSubtotal(sub);
            nuevos.add(det);
        }

        if (nuevos.isEmpty()) {
            throw new IllegalStateException("La venta debe conservar al menos un producto");
        }

        BigDecimal nuevoTotal = Boolean.TRUE.equals(datos.conImpuestos())
                ? subtotal.multiply(new BigDecimal("1.16"))
                : subtotal;

        Long nuevoTipoPago = datos.idTipoPago() != null ? datos.idTipoPago() : venta.getIdTipoPago();
        venta.setIdTipoPago(nuevoTipoPago);
        venta.setMontoTotal(nuevoTotal);
        ventaRepository.save(venta);

        for (DetalleVenta det : nuevos) {
            detalleRepository.save(det);
        }

        if (nuevoTipoPago == 1L) {
            op.setEfectivo(op.getEfectivo().add(nuevoTotal));
        } else {
            op.setTransferencia(op.getTransferencia().add(nuevoTotal));
        }
        operacionRepository.save(op);

        return ResponseEntity.ok(Map.of("mensaje", "Venta actualizada correctamente"));
    }

    @DeleteMapping("/{idVenta}")
    @Transactional
    public ResponseEntity<?> eliminarVenta(@PathVariable Long idVenta, HttpSession sesion) {
        Object idSesion = sesion.getAttribute("idLocatario");
        if (idSesion == null) return ResponseEntity.status(401).body("Inicia sesión");

        Venta venta = ventaRepository.findById(idVenta).orElse(null);
        if (venta == null) return ResponseEntity.status(404).body("Venta no encontrada");

        Operacion op = operacionRepository.findById(venta.getIdFichaje()).orElse(null);
        if (op == null) return ResponseEntity.status(404).body("Operación no encontrada");

        Local local = localRepository.findById(op.getIdLocal()).orElse(null);
        if (local == null || !idSesion.toString().equals(local.getIdLocatario())) {
            return ResponseEntity.status(403).body("Sin permiso");
        }

        // Devolver stock de cada producto vendido
        List<DetalleVenta> detalles = detalleRepository.findByIdVenta(idVenta);
        for (DetalleVenta d : detalles) {
            productoRepository.findById(d.getIdProducto()).ifPresent(p -> {
                p.setStock(p.getStock().add(d.getCantidad()));
                productoRepository.save(p);
            });
        }

        // Ajustar operación de caja si sigue abierta
        if (op.getHoraCierre() == null) {
            op.setNumTransaccion(Math.max(0, op.getNumTransaccion() - 1));
            if (venta.getIdTipoPago() == 1L) {
                op.setEfectivo(op.getEfectivo().subtract(venta.getMontoTotal()));
            } else {
                op.setTransferencia(op.getTransferencia().subtract(venta.getMontoTotal()));
            }
            operacionRepository.save(op);
        }

        detalleRepository.deleteByIdVenta(idVenta);
        ventaRepository.delete(venta);

        return ResponseEntity.ok(Map.of("mensaje", "Venta eliminada y stock restaurado"));
    }

    private void verificarStockBajo(Producto p) {
        if (p.getStock() == null) return;
        String icono = (p.getIcon() == null || p.getIcon().isBlank()) ? "⚠️" : p.getIcon();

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
}