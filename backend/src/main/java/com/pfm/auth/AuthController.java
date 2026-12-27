package com.pfm.auth;

import com.pfm.auth.dto.LoginRequest;
import com.pfm.auth.dto.RegisterRequest;
import com.pfm.auth.dto.TokenResponse;
import com.pfm.user.dto.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final RefreshTokenCookie refreshTokenCookie;
    private final AuthRateLimiter rateLimiter;

    public AuthController(AuthService authService,
                          RefreshTokenCookie refreshTokenCookie,
                          AuthRateLimiter rateLimiter) {
        this.authService = authService;
        this.refreshTokenCookie = refreshTokenCookie;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest request,
                                 HttpServletRequest http) {
        rateLimiter.countRegistration(http.getRemoteAddr());
        return authService.register(request);
    }

    @PostMapping("/login")
    public ResponseEntity<TokenResponse> login(
        @Valid @RequestBody LoginRequest request,
        @CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken,
        HttpServletRequest http) {
        AuthRateLimiter.LoginAttempt attempt =
            rateLimiter.countLogin(request.email(), http.getRemoteAddr());
        AuthSession session = authService.login(request, refreshToken);
        rateLimiter.loginSucceeded(attempt);
        return respond(session);
    }

    @PostMapping("/refresh")
    public ResponseEntity<TokenResponse> refresh(
        @CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken) {
        return respond(authService.refresh(refreshToken));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
        @CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
            .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.clear())
            .build();
    }

    private ResponseEntity<TokenResponse> respond(AuthSession session) {
        return ResponseEntity.ok()
            .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.create(session.refreshToken()))
            .body(session.accessToken());
    }
}
