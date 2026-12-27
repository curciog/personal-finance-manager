package com.pfm.auth;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;

public class TooManyAttemptsException extends ResponseStatusException {

    private final long retryAfterSeconds;

    TooManyAttemptsException(Duration wait) {
        super(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again later.");
        // Rounded up: a client that waits exactly this long must not be refused again
        this.retryAfterSeconds = wait.plusSeconds(1).minusNanos(1).toSeconds();
    }

    @Override
    public HttpHeaders getHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.RETRY_AFTER, Long.toString(retryAfterSeconds));
        return headers;
    }
}
