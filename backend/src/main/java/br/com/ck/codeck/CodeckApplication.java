package br.com.ck.codeck;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class CodeckApplication {
    public static void main(String[] args) {
        // Instantes são gravados em UTC; o fuso do estudante é aplicado nas regras (ofensiva, lembretes).
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(CodeckApplication.class, args);
    }
}
