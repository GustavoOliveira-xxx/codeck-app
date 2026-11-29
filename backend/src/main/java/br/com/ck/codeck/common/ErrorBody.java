package br.com.ck.codeck.common;

import java.util.List;

/** Formato padrão de erro da API: {@code {"error": "codigo", "message": "texto", "details": [...]}}. */
public record ErrorBody(String error, String message, List<String> details) {}
