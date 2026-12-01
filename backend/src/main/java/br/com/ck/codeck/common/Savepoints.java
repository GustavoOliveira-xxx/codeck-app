package br.com.ck.codeck.common;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.function.Supplier;

/**
 * Gravações que podem colidir com uma chave única (idempotência por clientEventId, event_key, dedupe_key...).
 *
 * <p>O código grava e trata {@link org.springframework.dao.DuplicateKeyException} como "já existia". No MySQL/TiDB e no H2
 * só a instrução que falhou é descartada; no PostgreSQL a transação inteira fica abortada e tudo o que vem depois falha.
 * Dentro de uma transação, a gravação roda num savepoint: em caso de duplicata, só ela é desfeita e a exceção segue para
 * o chamador, com o mesmo comportamento nos três bancos. Fora de transação, roda direto (autocommit).</p>
 */
@Component
public class Savepoints {
    private final TransactionTemplate nested;

    public Savepoints(PlatformTransactionManager tm) {
        this.nested = new TransactionTemplate(tm);
        this.nested.setPropagationBehavior(TransactionDefinition.PROPAGATION_NESTED);
    }

    public <T> T isolate(Supplier<T> write) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) return write.get();
        return nested.execute(status -> write.get());
    }
}
