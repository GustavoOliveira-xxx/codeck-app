package br.com.ck.codeck.common;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.function.Supplier;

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
