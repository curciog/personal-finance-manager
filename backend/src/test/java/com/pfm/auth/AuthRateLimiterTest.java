package com.pfm.auth;

import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AuthRateLimiterTest {

    private static final Duration WINDOW = Duration.ofMinutes(15);

    private final MutableClock clock = new MutableClock();
    private final AuthRateLimiter limiter = new AuthRateLimiter(
        new RateLimitProperties(100,
            new RateLimitProperties.Limit(3, WINDOW),
            new RateLimitProperties.Limit(5, WINDOW),
            new RateLimitProperties.Limit(2, Duration.ofHours(1)),
            new RateLimitProperties.Limit(3, WINDOW)),
        clock);

    @Test
    void refusesAfterTheLimitAndSaysHowLongToWait() {
        fail("ana@example.com", "1.1.1.1", 3);
        clock.advance(Duration.ofMinutes(10));

        assertEquals("300", retryAfter("ana@example.com", "1.1.1.1"));
    }

    @Test
    void countsTheSameEmailInAnyCaseAsOne() {
        fail("ana@example.com", "1.1.1.1", 3);

        retryAfter("ANA@Example.com", "1.1.1.1");
    }

    @Test
    void leavesTheSameEmailFreeFromAnotherAddress() {
        fail("ana@example.com", "1.1.1.1", 3);

        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "2.2.2.2"));
    }

    @Test
    void freesEachAttemptWhenItLeavesTheWindow() {
        limiter.countLogin("ana@example.com", "1.1.1.1");
        clock.advance(Duration.ofMinutes(10));
        fail("ana@example.com", "1.1.1.1", 2);

        clock.advance(Duration.ofMinutes(5));

        // Only the first one is 15 minutes old
        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "1.1.1.1"));
        assertEquals("600", retryAfter("ana@example.com", "1.1.1.1"));
    }

    @Test
    void doesNotCountRefusedAttempts() {
        fail("ana@example.com", "1.1.1.1", 3);
        for (int i = 0; i < 10; i++) {
            retryAfter("ana@example.com", "1.1.1.1");
        }
        // Nor against the address, which has 3 of its 5
        fail("bia@example.com", "1.1.1.1", 2);

        clock.advance(WINDOW);

        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "1.1.1.1"));
    }

    @Test
    void limitsAnAddressOverAllTheEmailsItTries() {
        for (int i = 0; i < 5; i++) {
            limiter.countLogin("user" + i + "@example.com", "1.1.1.1");
        }

        retryAfter("new@example.com", "1.1.1.1");
        assertDoesNotThrow(() -> limiter.countLogin("new@example.com", "2.2.2.2"));
    }

    @Test
    void startsOverForTheEmailAfterASuccessButKeepsTheFailuresOfTheAddress() {
        fail("ana@example.com", "1.1.1.1", 2);
        limiter.loginSucceeded(limiter.countLogin("ana@example.com", "1.1.1.1"));

        fail("ana@example.com", "1.1.1.1", 3);
        // 2 failures before the success and 3 after it: the address is at its 5
        retryAfter("bia@example.com", "1.1.1.1");
    }

    @Test
    void doesNotCountSuccessfulLoginsAgainstTheAddress() {
        for (int i = 0; i < 50; i++) {
            limiter.loginSucceeded(limiter.countLogin("ana@example.com", "1.1.1.1"));
        }

        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "1.1.1.1"));
    }

    @Test
    void limitsRegistrationsByAddress() {
        limiter.countRegistration("1.1.1.1");
        limiter.countRegistration("1.1.1.1");

        TooManyAttemptsException refused = assertThrows(TooManyAttemptsException.class,
            () -> limiter.countRegistration("1.1.1.1"));
        assertEquals("3600", refused.getHeaders().getFirst("Retry-After"));
        assertDoesNotThrow(() -> limiter.countRegistration("2.2.2.2"));
    }

    @Test
    void roundsTheWaitUpToWholeSeconds() {
        fail("ana@example.com", "1.1.1.1", 3);
        clock.advance(WINDOW.minusMillis(1));

        assertEquals("1", retryAfter("ana@example.com", "1.1.1.1"));
    }

    @Test
    void holdsNoMoreKeysThanTheMaximum() {
        AttemptLimit limit = new AttemptLimit(new RateLimitProperties.Limit(3, WINDOW), 100);

        for (int i = 0; i < 1_000; i++) {
            limit.count("key" + i, clock.instant());
        }

        assertTrue(limit.size() <= 100, "kept " + limit.size());
    }

    @Test
    void countsTheLoginsOfAnIpv6NetworkAsOne() {
        fail("ana@example.com", "2001:db8:0:1::7", 3);

        retryAfter("ana@example.com", "2001:db8:0:1::8");
        // 3 of the network above and 2 here fill its 5, whatever the email
        fail("bia@example.com", "2001:db8:0:1::9", 2);
        retryAfter("new@example.com", "2001:db8:0:1::a");
        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "2001:db8:0:2::7"));
    }

    @Test
    void countsTheRegistrationsOfAnIpv6NetworkAsOne() {
        limiter.countRegistration("2001:db8:0:1::7");
        limiter.countRegistration("2001:db8:0:1::8");

        assertThrows(TooManyAttemptsException.class,
            () -> limiter.countRegistration("2001:db8:0:1::9"));
        assertDoesNotThrow(() -> limiter.countRegistration("2001:db8:0:2::7"));
    }

    @Test
    void countsAnIpv4WrittenAsIpv6WithTheSameIpv4() {
        fail("ana@example.com", "::ffff:1.1.1.1", 2);
        fail("ana@example.com", "1.1.1.1", 1);

        retryAfter("ana@example.com", "1.1.1.1");
        retryAfter("ana@example.com", "::ffff:1.1.1.1");
        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "::ffff:2.2.2.2"));

        limiter.countRegistration("::ffff:1.1.1.1");
        limiter.countRegistration("1.1.1.1");

        assertThrows(TooManyAttemptsException.class,
            () -> limiter.countRegistration("::ffff:1.1.1.1"));
        assertDoesNotThrow(() -> limiter.countRegistration("::ffff:2.2.2.2"));
    }

    @Test
    void countsATextThatIsNotAnAddress() {
        fail("ana@example.com", "unknown", 3);

        retryAfter("ana@example.com", "unknown");
        assertDoesNotThrow(() -> limiter.countLogin("ana@example.com", "not:an:address"));

        limiter.countRegistration("unknown");
        limiter.countRegistration("unknown");

        assertThrows(TooManyAttemptsException.class, () -> limiter.countRegistration("unknown"));
        assertDoesNotThrow(() -> limiter.countRegistration("not:an:address"));
    }

    private void fail(String email, String ip, int times) {
        for (int i = 0; i < times; i++) {
            limiter.countLogin(email, ip);
        }
    }

    private String retryAfter(String email, String ip) {
        TooManyAttemptsException refused = assertThrows(TooManyAttemptsException.class,
            () -> limiter.countLogin(email, ip));
        return refused.getHeaders().getFirst("Retry-After");
    }
}
