package com.pfm.auth;

import com.pfm.auth.dto.TokenResponse;

public record AuthSession(TokenResponse accessToken, String refreshToken) {
}
