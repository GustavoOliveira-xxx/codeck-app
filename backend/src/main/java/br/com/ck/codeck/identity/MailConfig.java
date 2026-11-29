package br.com.ck.codeck.identity;

import br.com.ck.codeck.config.CodeckProperties;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

@Configuration
public class MailConfig {
    @Bean
    public Mailer mailer(CodeckProperties props, ObjectProvider<JavaMailSender> sender) {
        if ("smtp".equalsIgnoreCase(props.mail().mode())) {
            JavaMailSender s = sender.getIfAvailable();
            if (s == null) throw new IllegalStateException("CODECK_MAIL_MODE=smtp exige spring.mail.host e credenciais no ambiente");
            return new SmtpMailer(s, props.mail().from());
        }
        return new OutboxMailer();
    }
}
