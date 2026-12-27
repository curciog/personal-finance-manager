package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.config.CronTask;
import org.springframework.scheduling.config.ScheduledTaskHolder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class RefreshTokenCleanupTest {

    @Autowired
    private RefreshTokenService service;

    @Autowired
    private RefreshTokenRepository repository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ScheduledTaskHolder scheduledTasks;

    private UUID userId;

    @BeforeEach
    void createUser() {
        userRepository.deleteAll();
        userId = userRepository.save(new User("Ana", "ana@example.com", "unused")).getId();
    }

    @Test
    void deletesOnlyTheExpiredSessions() {
        save("expired", Duration.ofSeconds(-1), false);
        save("expired and revoked", Duration.ofDays(-30), true);
        UUID active = save("active", Duration.ofDays(1), false);
        UUID revoked = save("revoked", Duration.ofDays(1), true);

        service.deleteExpired();

        assertEquals(
            Set.of(active, revoked),
            repository.findAll().stream().map(RefreshToken::getId).collect(Collectors.toSet()));
    }

    @Test
    void stillDetectsTheReuseOfARevokedTokenAfterwards() {
        String first = service.create(userId).token();
        String second = service.rotate(first).token();

        service.deleteExpired();

        assertThrows(ResponseStatusException.class, () -> service.rotate(first));
        // The reuse ended the whole family
        assertThrows(ResponseStatusException.class, () -> service.rotate(second));
    }

    @Test
    void runsOnceADayInTheTimeZoneOfTheApp() {
        List<String> expressions = scheduledTasks.getScheduledTasks().stream()
            .filter(task -> task.toString().endsWith("RefreshTokenService.deleteExpired"))
            .map(task -> ((CronTask) task.getTask()).getExpression())
            .toList();

        assertEquals(List.of("0 0 3 * * *"), expressions);
    }

    private UUID save(String hash, Duration untilExpiry, boolean revoked) {
        Instant now = Instant.now();
        RefreshToken token = new RefreshToken(userId, hash, UUID.randomUUID(), now.plus(untilExpiry));
        if (revoked) {
            token.revoke(now);
        }
        return repository.save(token).getId();
    }
}
