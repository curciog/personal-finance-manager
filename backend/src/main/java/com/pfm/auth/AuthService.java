package com.pfm.auth;

import com.pfm.auth.dto.LoginRequest;
import com.pfm.auth.dto.RegisterRequest;
import com.pfm.category.CategoryService;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import com.pfm.user.dto.UserResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokenService;
    private final RefreshTokenService refreshTokenService;
    private final CategoryService categoryService;
    // Compared when the email has no account, so that the answer takes as long as a wrong password
    private final String dummyPasswordHash;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       TokenService tokenService,
                       RefreshTokenService refreshTokenService,
                       CategoryService categoryService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.refreshTokenService = refreshTokenService;
        this.categoryService = categoryService;
        // Made by the same encoder, so that it costs the same as the hash of a real account
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String email = request.email().toLowerCase(Locale.ROOT);

        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is too long");
        }
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        User user = userRepository.save(new User(
            request.name().trim(),
            email,
            passwordEncoder.encode(request.password())));
        categoryService.createDefaults(user.getId());

        return new UserResponse(user.getId(), user.getName(), user.getEmail());
    }

    @Transactional
    public AuthSession login(LoginRequest request) {
        Optional<User> account = userRepository.findByEmail(request.email().toLowerCase(Locale.ROOT));
        boolean passwordMatches = passwordEncoder.matches(
            request.password(), account.map(User::getPasswordHash).orElse(dummyPasswordHash));
        User user = account
            .filter(found -> passwordMatches)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        return new AuthSession(
            tokenService.createAccessToken(user),
            refreshTokenService.create(user.getId()));
    }

    public AuthSession refresh(String refreshToken) {
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(refreshToken);
        User user = userRepository.findById(rotation.userId())
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid refresh token"));

        return new AuthSession(tokenService.createAccessToken(user), rotation.token());
    }

    public void logout(String refreshToken) {
        refreshTokenService.revoke(refreshToken);
    }
}
