package br.com.ck.codeck;

import br.com.ck.codeck.demo.DemoCommerceService;
import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class DemoCommerceTest extends IntegrationTest {

    String product(Client c, int i) { return c.get("/api/demo/products").json().path("products").get(i).path("id").asText(); }

    @Test
    void valoresECuponsCalculadosNoServidor() {
        Client c = client();
        String p = product(c, 0);
        JsonNode q = c.post("/api/demo/quote", Map.of("items", List.of(Map.of("productId", p, "quantity", 2)), "coupon", "CK10")).json();
        int unit = c.get("/api/demo/products").json().path("products").get(0).path("price_cents").asInt();
        assertThat(q.path("subtotalCents").asInt()).isEqualTo(unit * 2);
        assertThat(q.path("discountCents").asInt()).isEqualTo(Math.round(unit * 2 * 0.1f));
        assertThat(c.post("/api/demo/quote", Map.of("items", List.of(Map.of("productId", p, "quantity", 1)), "coupon", "EXPIRADO")).json().path("couponError").asText()).isEqualTo("coupon_expired");
    }

    @Test
    void aprovacaoRecusaCancelamentoEReembolsoComWebhooksIdempotentes() {
        Client u = signedUp(uniqueEmail());
        String p = product(u, 1);
        JsonNode order = u.post("/api/demo/orders", Map.of("items", List.of(Map.of("productId", p, "quantity", 1)))).json();
        String session = order.path("sessionId").asText();
        String orderId = order.path("orderId").asText();
        // Recusa
        JsonNode declined = u.post("/api/demo/test-checkout/" + session + "/pay", Map.of("card", DemoCommerceService.CARD_DECLINED)).json();
        assertThat(declined.path("status").asText()).isEqualTo("FAILED");
        // Nova tentativa e aprovação
        String session2 = u.post("/api/demo/orders/" + orderId + "/checkout", null).json().path("sessionId").asText();
        JsonNode paid = u.post("/api/demo/test-checkout/" + session2 + "/pay", Map.of("card", DemoCommerceService.CARD_OK)).json();
        assertThat(paid.path("status").asText()).isEqualTo("PAID");
        assertThat(paid.path("enrollments").get(0).path("status").asText()).isEqualTo("ACTIVE");
        // Matrícula fictícia não altera o acesso educacional (cursos continuam gratuitos e iguais).
        assertThat(u.get("/api/catalog").status()).isEqualTo(200);
        // Reembolso pelo operador
        Client op = login("recrutador@codeck.local", "codeck-test-123");
        JsonNode refunded = op.post("/api/demo/admin/orders/" + orderId + "/refund", Map.of()).json();
        assertThat(refunded.path("status").asText()).isEqualTo("REFUNDED");
        assertThat(refunded.path("enrollments").get(0).path("status").asText()).isEqualTo("REVOKED");
        // Cancelamento de outro pedido
        JsonNode o2 = u.post("/api/demo/orders", Map.of("items", List.of(Map.of("productId", p, "quantity", 1)))).json();
        assertThat(u.post("/api/demo/test-checkout/" + o2.path("sessionId").asText() + "/cancel", null).json().path("status").asText()).isEqualTo("CANCELED");
    }

    @Test
    void webhookExigeAssinaturaValidaEIgnoraRepeticao() throws Exception {
        Client u = signedUp(uniqueEmail());
        String p = product(u, 2);
        JsonNode order = u.post("/api/demo/orders", Map.of("items", List.of(Map.of("productId", p, "quantity", 1)))).json();
        String orderId = order.path("orderId").asText();
        int total = u.get("/api/demo/orders/" + orderId).json().path("total_cents").asInt();
        String payload = "{\"id\":\"evt_test_" + orderId + "\",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"client_reference_id\":\"" + orderId
                + "\",\"payment_status\":\"paid\",\"amount_total\":" + total + ",\"payment_intent\":\"pi_test_1\"}}}";
        long now = Instant.now().getEpochSecond();
        var forged = mvc.perform(post("/api/demo/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(payload)
                .header("Stripe-Signature", DemoCommerceService.sign(payload, "segredo-errado", now))).andReturn().getResponse();
        assertThat(forged.getStatus()).isEqualTo(400);
        var stale = mvc.perform(post("/api/demo/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(payload)
                .header("Stripe-Signature", DemoCommerceService.sign(payload, "whsec_local_dev_only", now - 3600))).andReturn().getResponse();
        assertThat(stale.getStatus()).isEqualTo(400);
        String sig = DemoCommerceService.sign(payload, "whsec_local_dev_only", now);
        var ok = mvc.perform(post("/api/demo/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(payload).header("Stripe-Signature", sig)).andReturn().getResponse();
        assertThat(ok.getContentAsString()).contains("paid");
        var dup = mvc.perform(post("/api/demo/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(payload).header("Stripe-Signature", sig)).andReturn().getResponse();
        assertThat(dup.getContentAsString()).contains("duplicate");
        assertThat(db.sql("SELECT COUNT(*) FROM demo_enrollments WHERE order_id = ?").param(orderId).query(Integer.class).single()).isEqualTo(1);
        // Valor divergente é rejeitado (pedido ainda não pago).
        String order2 = u.post("/api/demo/orders", Map.of("items", List.of(Map.of("productId", p, "quantity", 1)))).json().path("orderId").asText();
        String tampered = payload.replace("evt_test_", "evt_tamper_").replace(orderId, order2).replace("\"amount_total\":" + total, "\"amount_total\":1");
        var bad = mvc.perform(post("/api/demo/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(tampered)
                .header("Stripe-Signature", DemoCommerceService.sign(tampered, "whsec_local_dev_only", now))).andReturn().getResponse();
        assertThat(bad.getContentAsString()).contains("amount_mismatch");
        assertThat(u.get("/api/demo/orders/" + order2).json().path("status").asText()).isEqualTo("PENDING_PAYMENT");
    }
}
