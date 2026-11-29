package br.com.ck.codeck.common;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Limitador em memória por chave (janela deslizante). Suficiente para uma instância; troque por Redis ao escalar. */
@Component
public class RateLimiter {
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();
    private final Clock clock;

    public RateLimiter(Clock clock) { this.clock = clock; }

    public void check(String key, int max, long windowSeconds) {
        if (!tryAcquire(key, max, windowSeconds)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", "Muitas tentativas. Aguarde um pouco e tente de novo.");
        }
    }

    public boolean tryAcquire(String key, int max, long windowSeconds) {
        long now = clock.millis();
        long start = now - windowSeconds * 1000;
        Deque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() < start) q.pollFirst();
            if (q.size() >= max) return false;
            q.addLast(now);
            return true;
        }
    }

    public void reset(String key) { hits.remove(key); }

    public void clearAll() { hits.clear(); }
}
