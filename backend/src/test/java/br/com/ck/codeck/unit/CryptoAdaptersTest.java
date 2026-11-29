package br.com.ck.codeck.unit;

import br.com.ck.codeck.demo.DemoCommerceService;
import br.com.ck.codeck.identity.GoogleIdTokenVerifier;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CryptoAdaptersTest {

    @Test
    void idTokenGoogleValidadoNoServidor() throws Exception {
        RSAKey key = new RSAKeyGenerator(2048).keyID("k1").generate();
        var verifier = new GoogleIdTokenVerifier(new ImmutableJWKSet<>(new JWKSet(key.toPublicJWK())), "client-1", Clock.systemUTC());
        String ok = token(key, "https://accounts.google.com", "client-1", "n1", Instant.now().plusSeconds(600));
        var claims = verifier.verify(ok, "n1");
        assertThat(claims.email()).isEqualTo("ana@example.com");
        assertThat(claims.emailVerified()).isTrue();
        assertThatThrownBy(() -> verifier.verify(ok, "outro-nonce")).hasMessageContaining("nonce");
        assertThatThrownBy(() -> verifier.verify(token(key, "https://evil.example", "client-1", "n1", Instant.now().plusSeconds(600)), "n1")).hasMessageContaining("emissor");
        assertThatThrownBy(() -> verifier.verify(token(key, "accounts.google.com", "outro-client", "n1", Instant.now().plusSeconds(600)), "n1")).hasMessageContaining("audiência");
        assertThatThrownBy(() -> verifier.verify(token(key, "accounts.google.com", "client-1", "n1", Instant.now().minusSeconds(3600)), "n1")).hasMessageContaining("expirado");
        RSAKey other = new RSAKeyGenerator(2048).keyID("k1").generate();
        assertThatThrownBy(() -> verifier.verify(token(other, "accounts.google.com", "client-1", "n1", Instant.now().plusSeconds(600)), "n1")).hasMessageContaining("assinatura");
    }

    static String token(RSAKey key, String iss, String aud, String nonce, Instant exp) throws Exception {
        JWTClaimsSet c = new JWTClaimsSet.Builder().issuer(iss).audience(aud).subject("123").expirationTime(Date.from(exp))
                .claim("nonce", nonce).claim("email", "ana@example.com").claim("email_verified", true).claim("name", "Ana").build();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), c);
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    @Test
    void assinaturaDeWebhookNoFormatoStripe() {
        String payload = "{\"id\":\"evt_1\"}";
        long t = 1_700_000_000L;
        String header = DemoCommerceService.sign(payload, "whsec_x", t);
        assertThat(DemoCommerceService.verify(payload, header, "whsec_x", t + 10)).isTrue();
        assertThat(DemoCommerceService.verify(payload + " ", header, "whsec_x", t + 10)).isFalse();
        assertThat(DemoCommerceService.verify(payload, header, "whsec_y", t + 10)).isFalse();
        assertThat(DemoCommerceService.verify(payload, header, "whsec_x", t + 301)).isFalse();
        assertThat(DemoCommerceService.verify(payload, null, "whsec_x", t)).isFalse();
    }

    @Test
    void webPushAes128gcmDecifravelPeloAgente() throws Exception {
        // Agente do usuário (navegador) simulado.
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair ua = g.generateKeyPair();
        byte[] uaPub = point((ECPublicKey) ua.getPublic());
        byte[] auth = new byte[16];
        new java.security.SecureRandom().nextBytes(auth);
        byte[] body = br.com.ck.codeck.notify.WebPushSender.encrypt("{\"kind\":\"study\"}".getBytes(StandardCharsets.UTF_8), uaPub, auth);
        // Decifra seguindo a RFC 8291.
        ByteBuffer bb = ByteBuffer.wrap(body);
        byte[] salt = new byte[16]; bb.get(salt);
        assertThat(bb.getInt()).isEqualTo(4096);
        byte[] asPub = new byte[bb.get()]; bb.get(asPub);
        byte[] ct = new byte[bb.remaining()]; bb.get(ct);
        var kf = java.security.KeyFactory.getInstance("EC");
        var params = ((ECPublicKey) ua.getPublic()).getParams();
        var w = new java.security.spec.ECPoint(new java.math.BigInteger(1, Arrays.copyOfRange(asPub, 1, 33)), new java.math.BigInteger(1, Arrays.copyOfRange(asPub, 33, 65)));
        KeyAgreement ka = KeyAgreement.getInstance("ECDH");
        ka.init(ua.getPrivate());
        ka.doPhase(kf.generatePublic(new java.security.spec.ECPublicKeySpec(w, params)), true);
        byte[] ecdh = ka.generateSecret();
        byte[] ikm = hmac(hmac(auth, ecdh), cat("WebPush: info\0".getBytes(), uaPub, asPub, new byte[]{1}));
        byte[] prk = hmac(salt, ikm);
        byte[] cek = Arrays.copyOf(hmac(prk, cat("Content-Encoding: aes128gcm\0".getBytes(), new byte[]{1})), 16);
        byte[] nonce = Arrays.copyOf(hmac(prk, cat("Content-Encoding: nonce\0".getBytes(), new byte[]{1})), 12);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
        byte[] plain = c.doFinal(ct);
        assertThat(plain[plain.length - 1]).isEqualTo((byte) 2);
        assertThat(new String(plain, 0, plain.length - 1, StandardCharsets.UTF_8)).isEqualTo("{\"kind\":\"study\"}");
        String[] vapid = br.com.ck.codeck.notify.WebPushSender.generateVapidKeys();
        assertThat(java.util.Base64.getUrlDecoder().decode(vapid[0])).hasSize(65);
    }

    static byte[] point(ECPublicKey k) {
        byte[] x = fixed(k.getW().getAffineX().toByteArray()), y = fixed(k.getW().getAffineY().toByteArray());
        return cat(new byte[]{4}, x, y);
    }
    static byte[] fixed(byte[] b) { if (b.length == 32) return b; if (b.length > 32) return Arrays.copyOfRange(b, b.length - 32, b.length); byte[] o = new byte[32]; System.arraycopy(b, 0, o, 32 - b.length, b.length); return o; }
    static byte[] hmac(byte[] k, byte[] d) throws Exception { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(k, "HmacSHA256")); return m.doFinal(d); }
    static byte[] cat(byte[]... p) { var o = new java.io.ByteArrayOutputStream(); for (byte[] x : p) o.writeBytes(x); return o.toByteArray(); }
}
