package com.pfm.auth;

import com.pfm.user.UserRepository;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Service
@EnableConfigurationProperties(RefreshTokenProperties.class)
public class RefreshTokenService {

    private final RefreshTokenRepository repository;
    private final RefreshTokenProperties properties;
    private final UserRepository userRepository;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public RefreshTokenService(RefreshTokenRepository repository,
                               RefreshTokenProperties properties,
                               UserRepository userRepository,
                               Clock clock) {
        this.repository = repository;
        this.properties = properties;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Transactional
    public IssuedToken create(UUID userId) {
        UUID familyId = UUID.randomUUID();
        return new IssuedToken(save(userId, familyId), familyId);
    }

    /** Ends every session of the user and starts one, for the device that asked. */
    @Transactional
    public String replaceAll(UUID userId) {
        repository.revokeAllOfUser(userId, clock.instant());
        return create(userId).token();
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public Rotation rotate(String token) {
        if (token == null) {
            throw invalidToken();
        }
        String tokenHash = hash(token);
        lockUserOf(tokenHash);
        Instant now = clock.instant();
        RefreshToken current = repository.findByTokenHash(tokenHash)
            .orElseThrow(this::invalidToken);

        if (current.isRevoked()) {
            repository.revokeFamily(current.getFamilyId(), now);
            throw invalidToken();
        }
        if (current.isExpired(now)) {
            throw invalidToken();
        }
        current.revoke(now);
        return new Rotation(
            current.getUserId(),
            save(current.getUserId(), current.getFamilyId()),
            current.getFamilyId());
    }

    @Transactional
    public void revoke(String token) {
        if (token == null) {
            return;
        }
        String tokenHash = hash(token);
        lockUserOf(tokenHash);
        repository.findByTokenHash(tokenHash)
            .ifPresent(found -> repository.revokeFamily(found.getFamilyId(), clock.instant()));
    }

    // Only by expiry: a revoked token still in time is what tells that it was used again
    @Scheduled(cron = "${app.refresh-token.cleanup-cron}", zone = "${app.time-zone}")
    @Transactional
    public void deleteExpired() {
        repository.deleteExpired(clock.instant());
    }

    // Before any token is locked, here and in a password change: with one order for all of them,
    // none can deadlock with another
    private void lockUserOf(String tokenHash) {
        repository.findUserIdByTokenHash(tokenHash)
            .ifPresent(userRepository::findSharedById);
    }

    private String save(UUID userId, UUID familyId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        repository.save(new RefreshToken(
            userId, hash(token), familyId, clock.instant().plus(properties.ttl())));
        return token;
    }

    private String hash(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    private ResponseStatusException invalidToken() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
    }

    /** The family identifies the session: a rotation keeps it. */
    public record IssuedToken(String token, UUID familyId) {
    }

    public record Rotation(UUID userId, String token, UUID familyId) {
    }
}
