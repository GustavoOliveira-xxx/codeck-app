package br.com.ck.codeck.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "codeck")
public record CodeckProperties(
        String publicUrl,
        String contentDir,
        boolean contentAutopublish,
        String frontendDist,
        Cookies cookies,
        Session session,
        Mail mail,
        Seed seed,
        Google google,
        Executor executor,
        Push push,
        Xp xp,
        Streak streak,
        Review review,
        Demo demo,
        java.util.List<String> anonymousPreviewLessons) {

    public record Cookies(boolean secure) {}
    public record Session(int ttlDays, int recentAuthMinutes) {}
    /** requireVerification=false: contas novas entram sem confirmar o e-mail (primeira versão sem provedor de e-mail). */
    public record Mail(String mode, String from, Boolean requireVerification) {
        public boolean verificationRequired() { return requireVerification == null || requireVerification; }
    }
    public record Seed(boolean enabled, String password) {}
    public record Google(String clientId, String clientSecret) {
        public boolean enabled() { return clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank(); }
    }
    public record Executor(String url, String token, int ratePerMinute) {}
    public record Push(String vapidPublicKey, String vapidPrivateKey, String subject) {
        public boolean enabled() { return vapidPublicKey != null && !vapidPublicKey.isBlank() && vapidPrivateKey != null && !vapidPrivateKey.isBlank(); }
    }
    public record Xp(int lesson, int review, int train, int debug, int challenge, int mission, int finalAssessment) {}
    public record Streak(int initialFreezes, int maxFreezes, int refillAfterDays) {}
    public record Review(List<Integer> intervalsDays) {}
    public record Demo(String stripeSecretKey, String stripeWebhookSecret, String localWebhookSecret) {
        public boolean stripeEnabled() { return stripeSecretKey != null && stripeSecretKey.startsWith("sk_test_"); }
    }
}
