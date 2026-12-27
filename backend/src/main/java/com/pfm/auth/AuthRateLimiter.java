package com.pfm.auth;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Counts the attempts to sign in, to register and to change a password, and refuses those over the
 * limit. An attempt is counted before anything is checked, in the same step that allows it, so that requests sent at
 * once cannot all pass while none of them is counted yet. Refused requests are not counted.
 *
 * <p>The counts live in the memory of this instance: they start over when it restarts.
 */
@Component
@EnableConfigurationProperties(RateLimitProperties.class)
public class AuthRateLimiter {

    private final Clock clock;
    private final AttemptLimit loginPerEmailAndIp;
    private final AttemptLimit loginPerIp;
    private final AttemptLimit registerPerIp;
    private final AttemptLimit passwordChangePerUser;

    public AuthRateLimiter(RateLimitProperties properties, Clock clock) {
        this.clock = clock;
        this.loginPerEmailAndIp = new AttemptLimit(properties.loginPerEmailAndIp(), properties.maxEntries());
        this.loginPerIp = new AttemptLimit(properties.loginPerIp(), properties.maxEntries());
        this.registerPerIp = new AttemptLimit(properties.registerPerIp(), properties.maxEntries());
        this.passwordChangePerUser =
            new AttemptLimit(properties.passwordChangePerUser(), properties.maxEntries());
    }

    /**
     * Counts a login, which stays counted as a failure unless {@link #loginSucceeded} is told.
     */
    public synchronized LoginAttempt countLogin(String email, String ip) {
        Instant now = clock.instant();
        String client = ClientAddressKey.of(ip);
        // The same lower case the account is looked up with
        String emailAndIp = client + " " + email.toLowerCase(Locale.ROOT);

        Duration ofPair = loginPerEmailAndIp.waitFor(emailAndIp, now);
        Duration ofIp = loginPerIp.waitFor(client, now);
        refuseIfAny(ofPair.compareTo(ofIp) > 0 ? ofPair : ofIp);

        loginPerEmailAndIp.count(emailAndIp, now);
        loginPerIp.count(client, now);
        return new LoginAttempt(emailAndIp, client, now);
    }

    public synchronized void loginSucceeded(LoginAttempt attempt) {
        loginPerEmailAndIp.clear(attempt.emailAndIp());
        // Only this attempt: clearing the IP would let one own account reset the guessing of others
        loginPerIp.uncount(attempt.ip(), attempt.at());
    }

    public synchronized void countRegistration(String ip) {
        Instant now = clock.instant();
        String client = ClientAddressKey.of(ip);
        refuseIfAny(registerPerIp.waitFor(client, now));
        registerPerIp.count(client, now);
    }

    /**
     * Counts a password change, which stays counted as a wrong current password unless
     * {@link #currentPasswordAccepted} is told.
     */
    public synchronized PasswordAttempt countPasswordChange(UUID userId) {
        Instant now = clock.instant();
        String user = userId.toString();
        refuseIfAny(passwordChangePerUser.waitFor(user, now));
        passwordChangePerUser.count(user, now);
        return new PasswordAttempt(user, now);
    }

    public synchronized void currentPasswordAccepted(PasswordAttempt attempt) {
        passwordChangePerUser.uncount(attempt.user(), attempt.at());
    }

    private static void refuseIfAny(Duration wait) {
        if (wait.isPositive()) {
            throw new TooManyAttemptsException(wait);
        }
    }

    public record LoginAttempt(String emailAndIp, String ip, Instant at) {
    }

    public record PasswordAttempt(String user, Instant at) {
    }
}
