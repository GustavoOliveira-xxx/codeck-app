package br.com.ck.codeck.identity;

/** Adaptador de envio de e-mail. Em desenvolvimento usa a caixa de saída local; em produção, SMTP do provedor autorizado. */
public interface Mailer {
    void send(String to, String subject, String body);
}
