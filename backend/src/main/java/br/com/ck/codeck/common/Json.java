package br.com.ck.codeck.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

public final class Json {
    public static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    private Json() {}

    public static String write(Object o) {
        try { return MAPPER.writeValueAsString(o); } catch (Exception e) { throw new IllegalStateException(e); }
    }

    public static JsonNode read(String s) {
        try { return s == null ? MAPPER.nullNode() : MAPPER.readTree(s); } catch (Exception e) { throw new IllegalArgumentException("JSON inválido: " + e.getMessage()); }
    }

    public static <T> T read(String s, Class<T> type) {
        try { return MAPPER.readValue(s, type); } catch (Exception e) { throw new IllegalArgumentException("JSON inválido: " + e.getMessage()); }
    }

    public static ObjectNode object() { return MAPPER.createObjectNode(); }

    public static String text(JsonNode n, String field) {
        JsonNode v = n == null ? null : n.get(field);
        return v == null || v.isNull() ? null : v.asText();
    }
}
