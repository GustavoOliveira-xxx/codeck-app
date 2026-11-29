package br.com.ck.codeck.identity;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;

import java.net.URI;
import java.net.URL;
import java.time.Clock;
import java.util.Date;
import java.util.Set;

/** Valida o ID token do Google no servidor: assinatura (JWKS), emissor, audiência, expiração e nonce. */
public class GoogleIdTokenVerifier {
    public static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    public record Claims(String subject, String email, boolean emailVerified, String name) {}

    private final DefaultJWTProcessor<SecurityContext> processor;
    private final String clientId;
    private final Clock clock;

    public GoogleIdTokenVerifier(JWKSource<SecurityContext> keys, String clientId, Clock clock) {
        this.clientId = clientId;
        this.clock = clock;
        this.processor = new DefaultJWTProcessor<>();
        this.processor.setJWSKeySelector(new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, keys));
        this.processor.setJWTClaimsSetVerifier((claims, ctx) -> { /* verificado manualmente abaixo, com o relógio injetado */ });
    }

    public static GoogleIdTokenVerifier remote(String clientId, Clock clock) {
        try {
            URL url = URI.create("https://www.googleapis.com/oauth2/v3/certs").toURL();
            return new GoogleIdTokenVerifier(JWKSourceBuilder.create(url).build(), clientId, clock);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public Claims verify(String idToken, String expectedNonce) {
        JWTClaimsSet c;
        try {
            c = processor.process(idToken, null);
        } catch (Exception e) {
            throw new IllegalArgumentException("assinatura inválida");
        }
        if (!ISSUERS.contains(c.getIssuer())) throw new IllegalArgumentException("emissor inválido");
        if (c.getAudience() == null || !c.getAudience().contains(clientId)) throw new IllegalArgumentException("audiência inválida");
        Date exp = c.getExpirationTime();
        if (exp == null || exp.toInstant().isBefore(clock.instant().minusSeconds(60))) throw new IllegalArgumentException("token expirado");
        try {
            if (expectedNonce == null || !expectedNonce.equals(c.getStringClaim("nonce"))) throw new IllegalArgumentException("nonce inválido");
            Boolean verified = c.getBooleanClaim("email_verified");
            return new Claims(c.getSubject(), c.getStringClaim("email"), Boolean.TRUE.equals(verified), c.getStringClaim("name"));
        } catch (java.text.ParseException e) {
            throw new IllegalArgumentException("claims inválidas");
        }
    }
}
