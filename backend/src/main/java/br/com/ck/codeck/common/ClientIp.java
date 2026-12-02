package br.com.ck.codeck.common;

import jakarta.servlet.http.HttpServletRequest;

public final class ClientIp {
    private ClientIp() {}
    public static String of(HttpServletRequest req) { return req.getRemoteAddr(); }
}
