package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.learner.LearnerService;
import br.com.ck.codeck.notify.PreferencesService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.EnumSet;

/**
 * Contas fictícias para desenvolvimento e para o ambiente demonstrativo (recrutadores). Só roda com
 * codeck.seed.enabled=true e senha definida; em produção fica desligado por padrão.
 */
@Component
@Order(20)
public class DevSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DevSeeder.class);
    private final CodeckProperties props;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final LearnerService learners;
    private final PreferencesService preferences;
    private final Clock clock;

    public DevSeeder(CodeckProperties props, UserRepository users, PasswordEncoder encoder, LearnerService learners, PreferencesService preferences, Clock clock) {
        this.props = props; this.users = users; this.encoder = encoder; this.learners = learners; this.preferences = preferences; this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!props.seed().enabled() || props.seed().password() == null || props.seed().password().isBlank()) return;
        seed("admin@codeck.local", "Admin CodeCK", EnumSet.of(Role.STUDENT, Role.ADMIN, Role.EDITOR));
        seed("editor@codeck.local", "Editor CodeCK", EnumSet.of(Role.STUDENT, Role.EDITOR));
        seed("estudante@codeck.local", "Estudante Demo", EnumSet.of(Role.STUDENT));
        seed("recrutador@codeck.local", "Recrutador Demo", EnumSet.of(Role.STUDENT, Role.COMMERCE_OPERATOR));
        log.info("Contas fictícias de desenvolvimento disponíveis (senha em CODECK_SEED_PASSWORD).");
    }

    private void seed(String email, String name, EnumSet<Role> roles) {
        if (users.findByEmail(email).isPresent()) return;
        Instant now = clock.instant();
        String learner = Ids.uuid();
        User u = new User(Ids.uuid(), email, true, encoder.encode(props.seed().password()), name, roles, learner, false, null, now, 0, null, now);
        users.insert(u, now);
        learners.createUserLearner(learner, u.id());
        preferences.createDefaults(u.id(), "pt-BR", "America/Sao_Paulo");
    }
}
