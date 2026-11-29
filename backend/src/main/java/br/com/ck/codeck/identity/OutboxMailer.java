package br.com.ck.codeck.identity;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Caixa de saída em memória para desenvolvimento e testes. Não registra o conteúdo (links com tokens) em log;
 * as mensagens ficam visíveis apenas em /api/dev/outbox quando o modo outbox está ativo.
 */
public class OutboxMailer implements Mailer {
    private static final Logger log = LoggerFactory.getLogger(OutboxMailer.class);
    public record Message(String to, String subject, String body, Instant at) {}
    private final List<Message> messages = Collections.synchronizedList(new ArrayList<>());

    @Override
    public void send(String to, String subject, String body) {
        messages.add(new Message(to, subject, body, Instant.now()));
        if (messages.size() > 200) messages.remove(0);
        log.info("E-mail de desenvolvimento enfileirado na caixa de saída local: assunto='{}'", subject);
    }

    public List<Message> messages() { synchronized (messages) { return List.copyOf(messages); } }

    public void clear() { messages.clear(); }
}
