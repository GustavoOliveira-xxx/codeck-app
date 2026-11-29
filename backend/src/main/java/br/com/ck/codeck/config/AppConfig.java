package br.com.ck.codeck.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;

@Configuration
public class AppConfig {

    @Bean
    public Clock clock() { return Clock.systemUTC(); }

    /** DATETIME é sempre UTC; o driver MySQL/TiDB devolve LocalDateTime, então serializamos com "Z" como o H2 (Timestamp). */
    @Bean
    public com.fasterxml.jackson.databind.Module utcLocalDateTimeModule() {
        com.fasterxml.jackson.databind.module.SimpleModule m = new com.fasterxml.jackson.databind.module.SimpleModule("codeck-utc");
        m.addSerializer(java.time.LocalDateTime.class, new com.fasterxml.jackson.databind.JsonSerializer<>() {
            @Override
            public void serialize(java.time.LocalDateTime v, com.fasterxml.jackson.core.JsonGenerator g, com.fasterxml.jackson.databind.SerializerProvider p) throws java.io.IOException {
                g.writeString(v.toInstant(java.time.ZoneOffset.UTC).toString());
            }
        });
        return m;
    }

    @Bean
    public PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean
    public OpenAPI openApi() {
        return new OpenAPI()
                .info(new Info().title("CodeCK API").version("1.0.0")
                        .description("""
                                API do CodeCK (Conscious Knowledge).

                                **Autenticação**: cookie de sessão `codeck_session` (HttpOnly), emitido por `/api/auth/login`, \
                                `/api/auth/register` + verificação, ou login Google.

                                **CSRF**: requisições POST/PUT/PATCH/DELETE precisam do cabeçalho `X-CSRF-Token` com o valor do cookie \
                                `codeck_csrf` (exceto o webhook do Stripe).

                                **Idempotência**: tentativas e eventos de sincronização usam `clientEventId` gerado no cliente; \
                                reenvios devolvem o mesmo resultado sem duplicar progresso, XP ou ofensiva.

                                **Erros**: `{"error": "codigo", "message": "texto", "details": []}` com status HTTP adequado \
                                (400 validação, 401 sem sessão, 403 sem permissão, 404, 409 conflito, 429 limite, 503 executor indisponível).""" ))
                .components(new Components()
                        .addSecuritySchemes("session", new SecurityScheme().type(SecurityScheme.Type.APIKEY).in(SecurityScheme.In.COOKIE).name("codeck_session"))
                        .addSecuritySchemes("csrf", new SecurityScheme().type(SecurityScheme.Type.APIKEY).in(SecurityScheme.In.HEADER).name("X-CSRF-Token")));
    }
}
