package com.pfm.auth;

import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

/** Refuses the access token of a session that was ended, by a logout or a password change. */
@Component
public class SessionTokenValidator implements OAuth2TokenValidator<Jwt> {

    private static final OAuth2Error ENDED_SESSION = new OAuth2Error(
        OAuth2ErrorCodes.INVALID_TOKEN, "The token has no active session", null);

    private final RefreshTokenRepository repository;

    public SessionTokenValidator(RefreshTokenRepository repository) {
        this.repository = repository;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        return hasActiveSession(jwt.getClaims().get("sid"))
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(ENDED_SESSION);
    }

    private boolean hasActiveSession(Object sid) {
        if (!(sid instanceof String value)) {
            return false;
        }
        UUID familyId;
        try {
            familyId = UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            return false;
        }
        return repository.existsByFamilyIdAndRevokedAtIsNullAndExpiresAtAfter(familyId, Instant.now());
    }
}
