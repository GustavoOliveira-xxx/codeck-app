package br.com.ck.codeck.executor;

import java.util.LinkedHashMap;
import java.util.Map;

/** JSON mínimo (objeto plano de strings) para manter o executor sem dependências. */
final class MiniJson {
    private MiniJson() {}

    static Map<String, String> parseFlat(String s) {
        Map<String, String> out = new LinkedHashMap<>();
        int[] i = {0};
        skip(s, i);
        expect(s, i, '{');
        skip(s, i);
        if (peek(s, i) == '}') return out;
        while (true) {
            skip(s, i);
            String key = string(s, i);
            skip(s, i);
            expect(s, i, ':');
            skip(s, i);
            char c = peek(s, i);
            String value;
            if (c == '"') value = string(s, i);
            else {
                int start = i[0];
                while (i[0] < s.length() && ",}".indexOf(s.charAt(i[0])) < 0) i[0]++;
                value = s.substring(start, i[0]).trim();
                if ("null".equals(value)) value = null;
            }
            if (value != null) out.put(key, value);
            skip(s, i);
            char n = s.charAt(i[0]++);
            if (n == '}') return out;
            if (n != ',') throw new IllegalArgumentException("JSON inválido");
        }
    }

    private static String string(String s, int[] i) {
        expect(s, i, '"');
        StringBuilder sb = new StringBuilder();
        while (true) {
            char c = s.charAt(i[0]++);
            if (c == '"') return sb.toString();
            if (c == '\\') {
                char e = s.charAt(i[0]++);
                switch (e) {
                    case 'n' -> sb.append('\n');
                    case 't' -> sb.append('\t');
                    case 'r' -> sb.append('\r');
                    case 'b' -> sb.append('\b');
                    case 'f' -> sb.append('\f');
                    case 'u' -> { sb.append((char) Integer.parseInt(s.substring(i[0], i[0] + 4), 16)); i[0] += 4; }
                    default -> sb.append(e);
                }
            } else sb.append(c);
        }
    }

    static String quote(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> { if (c < 0x20) sb.append(String.format("\\u%04x", (int) c)); else sb.append(c); }
            }
        }
        return sb.append('"').toString();
    }

    private static void skip(String s, int[] i) { while (i[0] < s.length() && Character.isWhitespace(s.charAt(i[0]))) i[0]++; }
    private static char peek(String s, int[] i) { return s.charAt(i[0]); }
    private static void expect(String s, int[] i, char c) { if (s.charAt(i[0]++) != c) throw new IllegalArgumentException("JSON inválido"); }
}
