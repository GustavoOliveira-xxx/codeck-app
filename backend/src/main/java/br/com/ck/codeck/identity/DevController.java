package br.com.ck.codeck.identity;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Caixa de saída de e-mails para desenvolvimento e testes (somente com CODECK_MAIL_MODE=outbox). */
@RestController
@RequestMapping("/api/dev")
@Tag(name = "Desenvolvimento", description = "Disponível apenas no modo de e-mail outbox (local)")
public class DevController {
    private final Mailer mailer;

    public DevController(Mailer mailer) { this.mailer = mailer; }

    @GetMapping("/outbox")
    @Operation(summary = "E-mails enviados pelo adaptador local (verificação e redefinição)")
    public ResponseEntity<List<OutboxMailer.Message>> outbox() {
        if (!(mailer instanceof OutboxMailer o)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(o.messages().reversed());
    }
}
