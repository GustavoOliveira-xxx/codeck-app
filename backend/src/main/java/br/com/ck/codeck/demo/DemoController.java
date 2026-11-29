package br.com.ck.codeck.demo;

import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.Role;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/demo")
@Tag(name = "Comércio demonstrativo (simulação)", description = "Produtos fictícios, carrinho, cupons, pedidos, checkout Stripe Sandbox ou gateway de teste local, webhooks e painel. Não altera o acesso a cursos educacionais.")
public class DemoController {
    private final DemoCommerceService service;

    public DemoController(DemoCommerceService service) { this.service = service; }

    public record CartRequest(List<DemoCommerceService.Line> items, String coupon) {}
    public record PayRequest(String card) {}
    public record RefundRequest(Integer amountCents) {}

    @GetMapping("/products")
    public Map<String, Object> products() {
        return Map.of("products", service.products(), "mode", service.stripe() ? "stripe_sandbox" : "local_test_gateway", "simulation", true);
    }

    @PostMapping("/quote")
    @Operation(summary = "Calcula itens, cupom e total no servidor")
    public DemoCommerceService.Quote quote(@RequestBody CartRequest r) { return service.quote(r.items(), r.coupon()); }

    @PostMapping("/orders")
    @RequireRole
    @Operation(summary = "Cria o pedido (valores do servidor) e abre o checkout")
    public Map<String, Object> create(@RequestBody CartRequest r) { return service.createOrder(CurrentUser.require().id(), r.items(), r.coupon()); }

    @GetMapping("/orders")
    @RequireRole
    public List<Map<String, Object>> mine() { return service.ordersOf(CurrentUser.require().id()); }

    @GetMapping("/orders/{id}")
    @RequireRole
    public Map<String, Object> order(@PathVariable String id) { return service.order(id, CurrentUser.require().id(), false); }

    @PostMapping("/orders/{id}/checkout")
    @RequireRole
    @Operation(summary = "Reabre o checkout após recusa ou cancelamento")
    public Map<String, Object> retry(@PathVariable String id) { return service.checkout(CurrentUser.require().id(), id); }

    @PostMapping("/orders/{id}/cancel")
    @RequireRole
    public Map<String, Object> cancel(@PathVariable String id) { return service.cancel(CurrentUser.require().id(), id); }

    @GetMapping("/test-checkout/{sessionId}")
    @RequireRole
    @Operation(summary = "Gateway de teste local: dados da sessão e cartões de teste")
    public Map<String, Object> testSession(@PathVariable String sessionId) { return service.localSession(sessionId, CurrentUser.require().id()); }

    @PostMapping("/test-checkout/{sessionId}/pay")
    @RequireRole
    @Operation(summary = "Gateway de teste local: paga com cartão de teste (4242... aprova, 4000 0000 0000 0002 recusa)")
    public Map<String, Object> testPay(@PathVariable String sessionId, @RequestBody PayRequest r) { return service.localPay(sessionId, CurrentUser.require().id(), r.card(), false); }

    @PostMapping("/test-checkout/{sessionId}/cancel")
    @RequireRole
    public Map<String, Object> testCancel(@PathVariable String sessionId) { return service.localPay(sessionId, CurrentUser.require().id(), null, true); }

    @PostMapping("/webhooks/stripe")
    @Operation(summary = "Webhook do Stripe Sandbox (assinatura Stripe-Signature verificada; eventos repetidos são ignorados)")
    public ResponseEntity<Map<String, String>> webhook(@RequestBody String payload, @RequestHeader(value = "Stripe-Signature", required = false) String sig) {
        return ResponseEntity.ok(Map.of("result", service.handleWebhook(payload, sig)));
    }

    @GetMapping("/admin")
    @RequireRole({Role.COMMERCE_OPERATOR, Role.ADMIN})
    @Operation(summary = "Painel demonstrativo: pedidos, pagamentos, reembolsos e webhooks fictícios")
    public Map<String, Object> admin() { return service.adminOverview(); }

    @GetMapping("/admin/orders/{id}")
    @RequireRole({Role.COMMERCE_OPERATOR, Role.ADMIN})
    public Map<String, Object> adminOrder(@PathVariable String id) { return service.order(id, null, true); }

    @PostMapping("/admin/orders/{id}/refund")
    @RequireRole({Role.COMMERCE_OPERATOR, Role.ADMIN})
    @Operation(summary = "Reembolso total ou parcial do pedido fictício")
    public Map<String, Object> refund(@PathVariable String id, @RequestBody(required = false) RefundRequest r) {
        return service.refund(id, r == null ? null : r.amountCents(), CurrentUser.require().id());
    }
}
