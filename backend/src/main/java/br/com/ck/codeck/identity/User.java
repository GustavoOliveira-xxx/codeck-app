package br.com.ck.codeck.identity;

import java.time.Instant;
import java.util.Set;

public record User(String id, String email, boolean emailVerified, String passwordHash, String displayName,
                   Set<Role> roles, String learnerId, boolean minor, Instant guardianConsentAt, Instant termsAcceptedAt,
                   int failedLogins, Instant lockedUntil, Instant createdAt) {
    public boolean has(Role r) { return roles.contains(r); }
}
