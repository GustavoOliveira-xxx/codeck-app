package br.com.ck.codeck.identity;

public interface Mailer {
    void send(String to, String subject, String body);
}
