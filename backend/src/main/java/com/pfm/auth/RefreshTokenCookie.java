package com.pfm.auth;

import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class RefreshTokenCookie {

    // The prefix makes the browser take it only as a Secure cookie, from a secure connection
    public static final String NAME = "__Secure-refresh_token";

    private final RefreshTokenProperties properties;

    public RefreshTokenCookie(RefreshTokenProperties properties) {
        this.properties = properties;
    }

    public String create(String token) {
        return build(token, properties.ttl());
    }

    public String clear() {
        return build("", Duration.ZERO);
    }

    private String build(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value)
            .httpOnly(true)
            .secure(true)
            .sameSite("Strict")
            .path("/api/v1/auth")
            .maxAge(maxAge)
            .build()
            .toString();
    }
}
