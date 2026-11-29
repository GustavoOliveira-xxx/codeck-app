package br.com.ck.codeck.common;

import org.springframework.http.HttpStatus;

import java.util.List;

/** Erro de negócio com código estável (traduzido no frontend) e mensagem segura para o cliente. */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final List<String> details;

    public ApiException(HttpStatus status, String code, String message) {
        this(status, code, message, List.of());
    }

    public ApiException(HttpStatus status, String code, String message, List<String> details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public List<String> details() { return details; }

    public static ApiException notFound(String what) { return new ApiException(HttpStatus.NOT_FOUND, "not_found", what + " não encontrado"); }
    public static ApiException badRequest(String code, String msg) { return new ApiException(HttpStatus.BAD_REQUEST, code, msg); }
    public static ApiException forbidden() { return new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Acesso negado"); }
    public static ApiException unauthorized() { return new ApiException(HttpStatus.UNAUTHORIZED, "unauthenticated", "Entre na sua conta para continuar"); }
    public static ApiException conflict(String code, String msg) { return new ApiException(HttpStatus.CONFLICT, code, msg); }
}
