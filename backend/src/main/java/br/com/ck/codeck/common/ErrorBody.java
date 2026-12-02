package br.com.ck.codeck.common;

import java.util.List;

public record ErrorBody(String error, String message, List<String> details) {}
