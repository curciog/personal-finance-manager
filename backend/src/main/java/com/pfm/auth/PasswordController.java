package com.pfm.auth;

import com.pfm.auth.dto.ChangePasswordRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

// Here, with the other password rules, although the path is under the user
@RestController
public class PasswordController {

    private final AuthService authService;

    private final RefreshTokenCookie refreshTokenCookie;

    public PasswordController(AuthService authService, RefreshTokenCookie refreshTokenCookie) {
        this.authService = authService;
        this.refreshTokenCookie = refreshTokenCookie;
    }

    @PutMapping("/api/v1/users/me/password")
    public ResponseEntity<Void> change(@AuthenticationPrincipal Jwt jwt,
                                       @Valid @RequestBody ChangePasswordRequest request) {
        String refreshToken =
            authService.changePassword(UUID.fromString(jwt.getSubject()), request);
        return ResponseEntity.noContent()
            .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.create(refreshToken))
            .build();
    }
}
