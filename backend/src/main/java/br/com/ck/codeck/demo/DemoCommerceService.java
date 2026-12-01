package br.com.ck.codeck.demo;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Comércio demonstrativo, isolado da área educacional (tabelas demo_*, rotas /api/demo, papel COMMERCE_OPERATOR).
 * Valores calculados no servidor; status confirmado por webhook assinado; reprocessamento idempotente por id de evento.
 * Gateway: Stripe Sandbox quando STRIPE_SECRET_KEY (sk_test_...) está configurada; senão, gateway de teste local que
 * emite eventos no mesmo formato e pelo mesmo caminho de verificação de assinatura.
 * Nenhuma compra altera o acesso a cursos educacionais, que continuam gratuitos.
 */
@Service
public class DemoCommerceService {
    private static final Logger log = LoggerFactory.getLogger(DemoCommerceService.class);
    public static final String CARD_OK = "4242424242424242";
    public static final String CARD_DECLINED = "4000000000000002";
    private static final long TOLERANCE_SECONDS = 300;

    private final JdbcClient db;

    private final Savepoints savepoints;
    private final Clock clock;
    private final CodeckProperties props;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public DemoCommerceService(JdbcClient db, Clock clock, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.props = props;
    }

    public boolean stripe() { return props.demo().stripeEnabled(); }

    public record Line(String productId, int quantity) {}
    public record Quote(List<Map<String, Object>> items, int subtotalCents, int discountCents, int totalCents, String coupon, String couponError) {}

    public List<Map<String, Object>> products() {
        return db.sql("SELECT id, sku, name_pt, name_en, description_pt, description_en, price_cents FROM demo_products WHERE active = TRUE ORDER BY sku").query().listOfRows();
    }

    public Quote quote(List<Line> lines, String couponCode) {
        if (lines == null || lines.isEmpty() || lines.size() > 20) throw ApiException.badRequest("empty_cart", "Carrinho vazio");
        Map<String, Integer> merged = new LinkedHashMap<>();
        for (Line l : lines) {
            if (l.quantity() < 1 || l.quantity() > 10) throw ApiException.badRequest("invalid_quantity", "Quantidade de 1 a 10");
            merged.merge(l.productId(), l.quantity(), Integer::sum);
        }
        int subtotal = 0;
        List<Map<String, Object>> items = new java.util.ArrayList<>();
        for (var e : merged.entrySet()) {
            Map<String, Object> p = db.sql("SELECT id, name_pt, name_en, price_cents FROM demo_products WHERE id = ? AND active = TRUE").param(e.getKey())
                    .query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.badRequest("invalid_product", "Produto inexistente"));
            int unit = ((Number) p.get("price_cents")).intValue();
            Map<String, Object> it = new LinkedHashMap<>(p);
            it.put("quantity", e.getValue());
            it.put("lineCents", unit * e.getValue());
            items.add(it);
            subtotal += unit * e.getValue();
        }
        int discount = 0;
        String applied = null, couponError = null;
        if (couponCode != null && !couponCode.isBlank()) {
            String code = couponCode.trim().toUpperCase();
            var c = db.sql("SELECT discount_kind, amount, active, expires_at FROM demo_coupons WHERE code = ?").param(code).query().listOfRows().stream().findFirst();
            if (c.isEmpty() || !Boolean.TRUE.equals(asBool(c.get().get("active")))) couponError = "coupon_invalid";
            else if (c.get().get("expires_at") != null && Times.toInstant(c.get().get("expires_at")).isBefore(clock.instant())) couponError = "coupon_expired";
            else {
                int amount = ((Number) c.get().get("amount")).intValue();
                discount = "PERCENT".equals(c.get().get("discount_kind")) ? Math.round(subtotal * amount / 100f) : amount;
                discount = Math.min(discount, subtotal - 100); // mínimo cobrado: R$ 1,00 (limite do processador)
                applied = code;
            }
        }
        return new Quote(items, subtotal, Math.max(0, discount), subtotal - Math.max(0, discount), applied, couponError);
    }

    @Transactional
    public Map<String, Object> createOrder(String userId, List<Line> lines, String coupon) {
        Quote q = quote(lines, coupon);
        if (q.couponError() != null) throw ApiException.badRequest(q.couponError(), "Cupom inválido ou expirado");
        String orderId = Ids.uuid();
        Instant now = clock.instant();
        db.sql("INSERT INTO demo_orders (id, user_id, status, subtotal_cents, discount_cents, total_cents, coupon_code, currency, created_at, updated_at) VALUES (?, ?, 'CREATED', ?, ?, ?, ?, 'BRL', ?, ?)")
                .params(orderId, userId, q.subtotalCents(), q.discountCents(), q.totalCents(), q.coupon(), Times.ts(now), Times.ts(now)).update();
        for (Map<String, Object> it : q.items()) {
            db.sql("INSERT INTO demo_order_items (order_id, product_id, quantity, unit_cents) VALUES (?, ?, ?, ?)")
                    .params(orderId, it.get("id"), it.get("quantity"), it.get("price_cents")).update();
        }
        return checkout(userId, orderId);
    }

    /** Abre (ou reabre após recusa/cancelamento) o checkout do pedido. */
    @Transactional
    public Map<String, Object> checkout(String userId, String orderId) {
        Map<String, Object> o = order(orderId, userId, false);
        String status = (String) o.get("status");
        if (!List.of("CREATED", "FAILED", "CANCELED", "PENDING_PAYMENT").contains(status)) throw ApiException.conflict("invalid_status", "Pedido não pode ir ao checkout no status " + status);
        int total = ((Number) o.get("total_cents")).intValue();
        String sessionId, url, provider;
        if (stripe()) {
            provider = "stripe";
            JsonNode s = stripeCreateSession(orderId, total);
            sessionId = s.path("id").asText();
            url = s.path("url").asText();
        } else {
            provider = "local";
            sessionId = "cs_local_" + Ids.shortToken(12);
            url = props.publicUrl() + "/demo/checkout-teste/" + sessionId;
        }
        Instant now = clock.instant();
        db.sql("UPDATE demo_orders SET status = 'PENDING_PAYMENT', provider = ?, provider_session_id = ?, checkout_url = ?, updated_at = ? WHERE id = ?")
                .params(provider, sessionId, url, Times.ts(now), orderId).update();
        db.sql("INSERT INTO demo_payments (id, order_id, provider, status, amount_cents, created_at, updated_at) VALUES (?, ?, ?, 'PENDING', ?, ?, ?)")
                .params(Ids.uuid(), orderId, provider, total, Times.ts(now), Times.ts(now)).update();
        return Map.of("orderId", orderId, "checkoutUrl", url, "sessionId", sessionId, "provider", provider);
    }

    public Map<String, Object> order(String orderId, String userId, boolean operator) {
        Map<String, Object> o = db.sql("SELECT * FROM demo_orders WHERE id = ?").param(orderId).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Pedido"));
        if (!operator && !o.get("user_id").equals(userId)) throw ApiException.notFound("Pedido");
        Map<String, Object> out = new LinkedHashMap<>(o);
        out.put("items", db.sql("SELECT i.product_id, i.quantity, i.unit_cents, p.name_pt, p.name_en FROM demo_order_items i JOIN demo_products p ON p.id = i.product_id WHERE i.order_id = ?").param(orderId).query().listOfRows());
        out.put("payments", db.sql("SELECT id, provider, status, amount_cents, refunded_cents, failure_reason, created_at, updated_at FROM demo_payments WHERE order_id = ? ORDER BY created_at").param(orderId).query().listOfRows());
        out.put("enrollments", db.sql("SELECT product_id, status, created_at FROM demo_enrollments WHERE order_id = ?").param(orderId).query().listOfRows());
        out.put("simulation", true);
        return out;
    }

    public List<Map<String, Object>> ordersOf(String userId) {
        return db.sql("SELECT id, status, total_cents, discount_cents, coupon_code, created_at, updated_at FROM demo_orders WHERE user_id = ? ORDER BY created_at DESC").param(userId).query().listOfRows();
    }

    @Transactional
    public Map<String, Object> cancel(String userId, String orderId) {
        Map<String, Object> o = order(orderId, userId, false);
        if (!List.of("CREATED", "PENDING_PAYMENT", "FAILED").contains(o.get("status"))) throw ApiException.conflict("invalid_status", "Só pedidos não pagos podem ser cancelados");
        setOrderStatus(orderId, "CANCELED");
        db.sql("UPDATE demo_payments SET status = 'CANCELED', updated_at = ? WHERE order_id = ? AND status = 'PENDING'").params(Times.ts(clock.instant()), orderId).update();
        return order(orderId, userId, false);
    }

    // ---------------- gateway de teste local ----------------

    public Map<String, Object> localSession(String sessionId, String userId) {
        Map<String, Object> o = db.sql("SELECT id, user_id, status, total_cents, currency FROM demo_orders WHERE provider = 'local' AND provider_session_id = ?").param(sessionId)
                .query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Sessão de checkout"));
        if (!o.get("user_id").equals(userId)) throw ApiException.notFound("Sessão de checkout");
        return Map.of("orderId", o.get("id"), "status", o.get("status"), "totalCents", o.get("total_cents"), "currency", o.get("currency"),
                "testCards", Map.of("approved", CARD_OK, "declined", CARD_DECLINED));
    }

    /** Simula o pagamento no gateway local: emite o evento assinado e o entrega ao mesmo handler do webhook. */
    public Map<String, Object> localPay(String sessionId, String userId, String card, boolean cancel) {
        if (stripe()) throw ApiException.badRequest("stripe_mode", "Gateway local desativado: use o checkout do Stripe Sandbox");
        Map<String, Object> s = localSession(sessionId, userId);
        String orderId = (String) s.get("orderId");
        if (!"PENDING_PAYMENT".equals(s.get("status"))) throw ApiException.conflict("invalid_status", "Sessão já finalizada");
        ObjectNode obj = Json.object();
        obj.put("id", sessionId);
        obj.put("object", "checkout.session");
        obj.put("client_reference_id", orderId);
        obj.putObject("metadata").put("order_id", orderId);
        obj.put("amount_total", ((Number) s.get("totalCents")).intValue());
        String type;
        String digits = card == null ? "" : card.replaceAll("\\D", "");
        if (cancel) {
            type = "checkout.session.expired";
        } else if (CARD_OK.equals(digits)) {
            type = "checkout.session.completed";
            obj.put("payment_status", "paid");
            obj.put("payment_intent", "pi_local_" + Ids.shortToken(10));
        } else {
            type = "payment_intent.payment_failed";
            obj.put("object", "payment_intent");
            obj.put("id", "pi_local_" + Ids.shortToken(10));
            obj.putObject("last_payment_error").put("code", CARD_DECLINED.equals(digits) ? "card_declined" : "invalid_number");
        }
        deliverLocal(type, obj);
        return order(orderId, userId, false);
    }

    private void deliverLocal(String type, ObjectNode object) {
        ObjectNode event = Json.object();
        event.put("id", "evt_local_" + Ids.shortToken(12));
        event.put("type", type);
        event.put("created", clock.instant().getEpochSecond());
        event.putObject("data").set("object", object);
        String payload = Json.write(event);
        handleWebhook(payload, sign(payload, props.demo().localWebhookSecret(), clock.instant().getEpochSecond()));
    }

    public static String sign(String payload, String secret, long timestamp) {
        return "t=" + timestamp + ",v1=" + hmacHex(secret, timestamp + "." + payload);
    }

    // ---------------- webhook ----------------

    /** Verifica a assinatura (formato Stripe-Signature) e processa o evento uma única vez. */
    @Transactional
    public String handleWebhook(String payload, String signatureHeader) {
        String secret = stripe() ? props.demo().stripeWebhookSecret() : props.demo().localWebhookSecret();
        if (secret == null || secret.isBlank() || !verify(payload, signatureHeader, secret, clock.instant().getEpochSecond())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "invalid_signature", "Assinatura do webhook inválida");
        }
        JsonNode event = Json.read(payload);
        String eventId = event.path("id").asText();
        String type = event.path("type").asText();
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO demo_webhook_events (event_id, provider, event_type, received_at) VALUES (?, ?, ?, ?)")
                    .params(eventId, stripe() ? "stripe" : "local", type, Times.ts(clock.instant())).update());
        } catch (DuplicateKeyException e) {
            return "duplicate";
        }
        String result = apply(type, event.path("data").path("object"));
        db.sql("UPDATE demo_webhook_events SET result = ? WHERE event_id = ?").params(result, eventId).update();
        return result;
    }

    public static boolean verify(String payload, String header, String secret, long nowEpoch) {
        if (header == null) return false;
        long t = -1;
        List<String> sigs = new java.util.ArrayList<>();
        for (String part : header.split(",")) {
            String[] kv = part.trim().split("=", 2);
            if (kv.length != 2) continue;
            if ("t".equals(kv[0])) { try { t = Long.parseLong(kv[1]); } catch (NumberFormatException ignored) { } }
            if ("v1".equals(kv[0])) sigs.add(kv[1]);
        }
        if (t < 0 || Math.abs(nowEpoch - t) > TOLERANCE_SECONDS) return false;
        byte[] expected = hmacHex(secret, t + "." + payload).getBytes(StandardCharsets.UTF_8);
        for (String s : sigs) if (MessageDigest.isEqual(expected, s.getBytes(StandardCharsets.UTF_8))) return true;
        return false;
    }

    private String apply(String type, JsonNode obj) {
        Instant now = clock.instant();
        switch (type) {
            case "checkout.session.completed" -> {
                String orderId = orderIdFrom(obj);
                if (orderId == null) return "ignored:no_order";
                if (!"paid".equals(obj.path("payment_status").asText())) return "ignored:unpaid";
                Map<String, Object> o = db.sql("SELECT status, total_cents, user_id FROM demo_orders WHERE id = ?").param(orderId).query().listOfRows().stream().findFirst().orElse(null);
                if (o == null) return "ignored:unknown_order";
                if ("PAID".equals(o.get("status")) || String.valueOf(o.get("status")).contains("REFUNDED")) return "noop:already_paid";
                int amount = obj.path("amount_total").asInt(-1);
                if (amount != ((Number) o.get("total_cents")).intValue()) {
                    log.warn("Webhook com valor divergente para pedido demo");
                    return "rejected:amount_mismatch";
                }
                db.sql("UPDATE demo_payments SET status = 'SUCCEEDED', provider_payment_id = ?, updated_at = ? WHERE order_id = ? AND status IN ('PENDING','FAILED')")
                        .params(obj.path("payment_intent").asText(null), Times.ts(now), orderId).update();
                setOrderStatus(orderId, "PAID");
                db.sql("SELECT product_id FROM demo_order_items WHERE order_id = ?").param(orderId).query(String.class).list().forEach(pid -> {
                    try {
                        savepoints.isolate(() -> db.sql("INSERT INTO demo_enrollments (order_id, product_id, user_id, status, created_at) VALUES (?, ?, ?, 'ACTIVE', ?)")
                                .params(orderId, pid, o.get("user_id"), Times.ts(now)).update());
                    } catch (DuplicateKeyException ignored) { }
                });
                return "paid";
            }
            case "payment_intent.payment_failed", "checkout.session.async_payment_failed" -> {
                String orderId = orderIdFrom(obj);
                String reason = obj.path("last_payment_error").path("code").asText("payment_failed");
                if (orderId == null) return "ignored:no_order";
                db.sql("UPDATE demo_payments SET status = 'FAILED', failure_reason = ?, updated_at = ? WHERE order_id = ? AND status = 'PENDING'").params(reason, Times.ts(now), orderId).update();
                db.sql("UPDATE demo_orders SET status = 'FAILED', updated_at = ? WHERE id = ? AND status = 'PENDING_PAYMENT'").params(Times.ts(now), orderId).update();
                return "failed";
            }
            case "checkout.session.expired" -> {
                String orderId = orderIdFrom(obj);
                if (orderId == null) return "ignored:no_order";
                db.sql("UPDATE demo_payments SET status = 'CANCELED', updated_at = ? WHERE order_id = ? AND status = 'PENDING'").params(Times.ts(now), orderId).update();
                db.sql("UPDATE demo_orders SET status = 'CANCELED', updated_at = ? WHERE id = ? AND status IN ('PENDING_PAYMENT','FAILED')").params(Times.ts(now), orderId).update();
                return "canceled";
            }
            case "charge.refunded" -> {
                String pi = obj.path("payment_intent").asText(null);
                if (pi == null) return "ignored:no_payment_intent";
                Map<String, Object> p = db.sql("SELECT id, order_id, amount_cents FROM demo_payments WHERE provider_payment_id = ?").param(pi).query().listOfRows().stream().findFirst().orElse(null);
                if (p == null) return "ignored:unknown_payment";
                int refunded = obj.path("amount_refunded").asInt(0);
                int amount = ((Number) p.get("amount_cents")).intValue();
                boolean full = refunded >= amount;
                db.sql("UPDATE demo_payments SET refunded_cents = ?, status = ?, updated_at = ? WHERE id = ?").params(refunded, full ? "REFUNDED" : "PARTIALLY_REFUNDED", Times.ts(now), p.get("id")).update();
                db.sql("UPDATE demo_refunds SET status = 'SUCCEEDED' WHERE payment_id = ? AND status = 'PENDING'").param(p.get("id")).update();
                setOrderStatus((String) p.get("order_id"), full ? "REFUNDED" : "PARTIALLY_REFUNDED");
                if (full) db.sql("UPDATE demo_enrollments SET status = 'REVOKED' WHERE order_id = ?").param(p.get("order_id")).update();
                return full ? "refunded" : "partially_refunded";
            }
            default -> { return "ignored:" + type; }
        }
    }

    private static String orderIdFrom(JsonNode obj) {
        String id = obj.path("metadata").path("order_id").asText(null);
        if (id == null || id.isBlank()) id = obj.path("client_reference_id").asText(null);
        return id == null || id.isBlank() ? null : id;
    }

    private void setOrderStatus(String orderId, String status) {
        db.sql("UPDATE demo_orders SET status = ?, updated_at = ? WHERE id = ?").params(status, Times.ts(clock.instant()), orderId).update();
    }

    // ---------------- reembolso (operador) ----------------

    @Transactional
    public Map<String, Object> refund(String orderId, Integer amountCents, String operatorId) {
        Map<String, Object> p = db.sql("SELECT id, provider, provider_payment_id, amount_cents, refunded_cents FROM demo_payments WHERE order_id = ? AND status IN ('SUCCEEDED','PARTIALLY_REFUNDED') ORDER BY created_at DESC")
                .param(orderId).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.conflict("not_paid", "Pedido sem pagamento confirmado"));
        int already = ((Number) p.get("refunded_cents")).intValue();
        int max = ((Number) p.get("amount_cents")).intValue() - already;
        int amount = amountCents == null ? max : amountCents;
        if (amount <= 0 || amount > max) throw ApiException.badRequest("invalid_amount", "Valor de reembolso inválido (máximo " + max + ")");
        String refundId = Ids.uuid();
        String providerRefund = null;
        if ("stripe".equals(p.get("provider"))) {
            JsonNode r = stripePost("/v1/refunds", Map.of("payment_intent", (String) p.get("provider_payment_id"), "amount", String.valueOf(amount)));
            providerRefund = r.path("id").asText();
        }
        db.sql("INSERT INTO demo_refunds (id, payment_id, amount_cents, status, provider_refund_id, created_at) VALUES (?, ?, ?, 'PENDING', ?, ?)")
                .params(refundId, p.get("id"), amount, providerRefund, Times.ts(clock.instant())).update();
        db.sql("INSERT INTO audit_log (id, actor_id, action, target, details, created_at) VALUES (?, ?, 'demo.refund', ?, ?, ?)")
                .params(Ids.uuid(), operatorId, orderId, String.valueOf(amount), Times.ts(clock.instant())).update();
        if ("local".equals(p.get("provider"))) {
            ObjectNode charge = Json.object();
            charge.put("id", "ch_local_" + Ids.shortToken(8));
            charge.put("object", "charge");
            charge.put("payment_intent", (String) p.get("provider_payment_id"));
            charge.put("amount_refunded", already + amount);
            deliverLocal("charge.refunded", charge);
        }
        return order(orderId, null, true);
    }

    public Map<String, Object> adminOverview() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("orders", db.sql("SELECT o.id, o.status, o.total_cents, o.discount_cents, o.coupon_code, o.provider, o.created_at, u.display_name AS customer FROM demo_orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 100").query().listOfRows());
        m.put("payments", db.sql("SELECT id, order_id, provider, status, amount_cents, refunded_cents, failure_reason, updated_at FROM demo_payments ORDER BY updated_at DESC LIMIT 100").query().listOfRows());
        m.put("refunds", db.sql("SELECT id, payment_id, amount_cents, status, created_at FROM demo_refunds ORDER BY created_at DESC LIMIT 100").query().listOfRows());
        m.put("webhooks", db.sql("SELECT event_id, provider, event_type, received_at, result FROM demo_webhook_events ORDER BY received_at DESC LIMIT 100").query().listOfRows());
        m.put("totals", db.sql("SELECT status, COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS cents FROM demo_orders GROUP BY status ORDER BY status").query().listOfRows());
        m.put("mode", stripe() ? "stripe_sandbox" : "local_test_gateway");
        return m;
    }

    // ---------------- Stripe Sandbox ----------------

    private JsonNode stripeCreateSession(String orderId, int totalCents) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("mode", "payment");
        f.put("success_url", props.publicUrl() + "/demo/pedidos/" + orderId + "?retorno=sucesso");
        f.put("cancel_url", props.publicUrl() + "/demo/pedidos/" + orderId + "?retorno=cancelado");
        f.put("client_reference_id", orderId);
        f.put("metadata[order_id]", orderId);
        f.put("payment_intent_data[metadata][order_id]", orderId);
        f.put("line_items[0][quantity]", "1");
        f.put("line_items[0][price_data][currency]", "brl");
        f.put("line_items[0][price_data][unit_amount]", String.valueOf(totalCents));
        f.put("line_items[0][price_data][product_data][name]", "Pedido fictício CodeCK (simulação)");
        return stripePost("/v1/checkout/sessions", f);
    }

    private JsonNode stripePost(String path, Map<String, String> form) {
        String body = form.entrySet().stream().map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.stripe.com" + path)).timeout(Duration.ofSeconds(20))
                    .header("Authorization", "Bearer " + props.demo().stripeSecretKey())
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .header("Idempotency-Key", Ids.sha256(path + body))
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() >= 300) {
                log.warn("Stripe respondeu {} em {}", r.statusCode(), path);
                throw new ApiException(HttpStatus.BAD_GATEWAY, "stripe_error", "Falha no Stripe Sandbox");
            }
            return Json.read(r.body());
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "stripe_unreachable", "Stripe Sandbox indisponível");
        }
    }

    static String hmacHex(String secret, String data) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(m.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static Boolean asBool(Object o) {
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        return false;
    }
}
