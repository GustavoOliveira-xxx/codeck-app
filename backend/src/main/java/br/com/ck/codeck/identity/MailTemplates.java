package br.com.ck.codeck.identity;

/** Textos de e-mail transacional em PT-BR e inglês. */
final class MailTemplates {
    private MailTemplates() {}

    static String[] verify(String locale, String name, String link) {
        if (en(locale)) return new String[]{"Confirm your CodeCK email",
                "Hi " + name + ",\n\nConfirm your email to start studying on CodeCK:\n" + link + "\n\nThe link expires in 24 hours and can be used once. If you did not create an account, ignore this message.\n\nCodeCK · Conscious Knowledge"};
        return new String[]{"Confirme seu e-mail no CodeCK",
                "Olá, " + name + "!\n\nConfirme seu e-mail para começar a estudar no CodeCK:\n" + link + "\n\nO link expira em 24 horas e pode ser usado uma vez. Se você não criou uma conta, ignore esta mensagem.\n\nCodeCK · Conscious Knowledge"};
    }

    static String[] reset(String locale, String link) {
        if (en(locale)) return new String[]{"Reset your CodeCK password",
                "Use this link to choose a new password:\n" + link + "\n\nThe link expires in 30 minutes and can be used once. All your sessions will be signed out. If you did not ask for this, ignore this message.\n\nCodeCK · Conscious Knowledge"};
        return new String[]{"Redefina sua senha do CodeCK",
                "Use este link para escolher uma nova senha:\n" + link + "\n\nO link expira em 30 minutos e pode ser usado uma vez. Todas as suas sessões serão encerradas. Se você não pediu, ignore esta mensagem.\n\nCodeCK · Conscious Knowledge"};
    }

    static String[] existing(String locale, String link) {
        if (en(locale)) return new String[]{"You already have a CodeCK account",
                "Someone tried to sign up with this email, but an account already exists. To sign in, go to " + link + ". If you forgot your password, use \"Forgot password\".\n\nCodeCK · Conscious Knowledge"};
        return new String[]{"Você já tem uma conta no CodeCK",
                "Alguém tentou se cadastrar com este e-mail, mas a conta já existe. Para entrar, acesse " + link + ". Se esqueceu a senha, use \"Esqueci minha senha\".\n\nCodeCK · Conscious Knowledge"};
    }

    private static boolean en(String locale) { return locale != null && locale.toLowerCase().startsWith("en"); }
}
