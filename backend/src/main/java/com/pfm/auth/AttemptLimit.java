package com.pfm.auth;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * At most {@code maxAttempts} for a key within any period as long as the window. It is not safe
 * for concurrent use: {@link AuthRateLimiter} takes care of that.
 */
class AttemptLimit {

    private final int maxAttempts;
    private final Duration window;
    private final Cache<String, List<Instant>> attempts;

    AttemptLimit(RateLimitProperties.Limit limit, int maxEntries) {
        this.maxAttempts = limit.maxAttempts();
        this.window = limit.window();
        // A key left alone for a whole window has nothing left to count
        this.attempts = Caffeine.newBuilder()
            .maximumSize(maxEntries)
            .expireAfterWrite(limit.window())
            .build();
    }

    /** How long until the key may try again; zero if it may now. */
    Duration waitFor(String key, Instant now) {
        List<Instant> recent = recent(key, now);
        return recent.size() < maxAttempts
            ? Duration.ZERO
            : Duration.between(now, recent.getFirst().plus(window));
    }

    void count(String key, Instant now) {
        List<Instant> recent = recent(key, now);
        recent.add(now);
        attempts.put(key, recent);
    }

    /** Takes back one attempt counted at that instant, keeping the others of the key. */
    void uncount(String key, Instant attempt) {
        List<Instant> counted = attempts.getIfPresent(key);
        if (counted != null) {
            counted.remove(attempt);
        }
    }

    void clear(String key) {
        attempts.invalidate(key);
    }

    long size() {
        attempts.cleanUp();
        return attempts.estimatedSize();
    }

    private List<Instant> recent(String key, Instant now) {
        List<Instant> counted = attempts.getIfPresent(key);
        List<Instant> recent = new ArrayList<>();
        if (counted != null) {
            counted.stream().filter(attempt -> attempt.plus(window).isAfter(now)).forEach(recent::add);
        }
        return recent;
    }
}
