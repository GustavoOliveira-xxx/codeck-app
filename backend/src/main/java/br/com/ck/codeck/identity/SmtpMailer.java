package br.com.ck.codeck.identity;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/** Envio real via SMTP (spring.mail.* com credenciais do provedor aprovado, definidas no ambiente). */
public class SmtpMailer implements Mailer {
    private static final Logger log = LoggerFactory.getLogger(SmtpMailer.class);
    private final JavaMailSender sender;
    private final String from;

    public SmtpMailer(JavaMailSender sender, String from) { this.sender = sender; this.from = from; }

    @Override
    public void send(String to, String subject, String body) {
        SimpleMailMessage m = new SimpleMailMessage();
        m.setFrom(from); m.setTo(to); m.setSubject(subject); m.setText(body);
        try {
            sender.send(m);
        } catch (Exception e) {
            log.warn("Falha ao enviar e-mail transacional: {}", e.getClass().getSimpleName());
        }
    }
}
