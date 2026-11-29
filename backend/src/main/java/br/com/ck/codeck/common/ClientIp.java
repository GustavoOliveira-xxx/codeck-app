package br.com.ck.codeck.common;

import jakarta.servlet.http.HttpServletRequest;

public final class ClientIp {
    private ClientIp() {}
    /** IP do cliente (server.forward-headers-strategy=framework já aplica X-Forwarded-For de proxies confiáveis). */
    public static String of(HttpServletRequest req) { return req.getRemoteAddr(); }
}
