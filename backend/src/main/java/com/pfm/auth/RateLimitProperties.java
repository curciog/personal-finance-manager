package com.pfm.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * @param maxEntries how many keys each of the four counts holds in memory at most
 */
@ConfigurationProperties("app.rate-limit")
public record RateLimitProperties(int maxEntries,
                                  Limit loginPerEmailAndIp,
                                  Limit loginPerIp,
                                  Limit registerPerIp,
                                  Limit passwordChangePerUser) {

    public record Limit(int maxAttempts, Duration window) {
    }
}
