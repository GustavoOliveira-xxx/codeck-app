package br.com.ck.codeck.identity;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/dev")
@Tag(name = "Desenvolvimento", description = "Disponível apenas no modo de e-mail outbox (local)")
public class DevController {
    private final Mailer mailer;
    private final boolean enabled;

    public DevController(Mailer mailer, @Value("${codeck.dev.outbox-endpoint:true}") boolean enabled) {
        this.mailer = mailer;
        this.enabled = enabled;
    }

    @GetMapping("/outbox")
    @Operation(summary = "E-mails enviados pelo adaptador local (verificação e redefinição)")
    public ResponseEntity<List<OutboxMailer.Message>> outbox() {
        if (!enabled || !(mailer instanceof OutboxMailer o)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(o.messages().reversed());
    }
}
