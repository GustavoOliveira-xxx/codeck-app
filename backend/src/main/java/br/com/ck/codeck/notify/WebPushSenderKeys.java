package br.com.ck.codeck.notify;

/** Gera um par de chaves VAPID para Web Push: java -cp target/classes br.com.ck.codeck.notify.WebPushSenderKeys */
public final class WebPushSenderKeys {
    private WebPushSenderKeys() {}

    public static void main(String[] args) throws Exception {
        String[] k = WebPushSender.generateVapidKeys();
        System.out.println("CODECK_VAPID_PUBLIC_KEY=" + k[0]);
        System.out.println("CODECK_VAPID_PRIVATE_KEY=" + k[1]);
    }
}
