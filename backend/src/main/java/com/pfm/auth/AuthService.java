package com.pfm.auth;

import com.pfm.auth.dto.ChangePasswordRequest;
import com.pfm.auth.dto.LoginRequest;
import com.pfm.auth.dto.RegisterRequest;
import com.pfm.category.CategoryService;
import com.pfm.shared.error.InvalidFieldException;
import com.pfm.user.Credentials;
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
    private final AuthRateLimiter rateLimiter;
    // Compared when the email has no account, so that the answer takes as long as a wrong password
    private final String dummyPasswordHash;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       TokenService tokenService,
                       RefreshTokenService refreshTokenService,
                       CategoryService categoryService,
                       AuthRateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.refreshTokenService = refreshTokenService;
        this.categoryService = categoryService;
        this.rateLimiter = rateLimiter;
        // Made by the same encoder, so that it costs the same as the hash of a real account
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String email = request.email().toLowerCase(Locale.ROOT);

        if (isTooLong(request.password())) {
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
    public AuthSession login(LoginRequest request, String previousRefreshToken) {
        Optional<Credentials> account =
            userRepository.findCredentialsByEmail(request.email().toLowerCase(Locale.ROOT));
        String passwordHash = account.map(Credentials::passwordHash).orElse(dummyPasswordHash);
        // BCrypt ignores what comes after the 72 bytes, and would let it in. Compared even so, for
        // every refused login to take as long
        boolean passwordMatches = passwordEncoder.matches(request.password(), passwordHash)
            && !isTooLong(request.password());
        // Locked only after the slow check. The password may have been changed during it, and then
        // the session would be one that the change did not end
        User user = account
            .filter(found -> passwordMatches)
            .flatMap(found -> userRepository.findSharedById(found.id()))
            .filter(locked -> locked.getPasswordHash().equals(passwordHash))
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        // The cookie of the new session takes the place of this one, which would otherwise stay valid
        refreshTokenService.revoke(previousRefreshToken);
        RefreshTokenService.IssuedToken issued = refreshTokenService.create(user.getId());
        return new AuthSession(
            tokenService.createAccessToken(user, issued.familyId()),
            issued.token());
    }

    @Transactional
    public String changePassword(UUID userId, ChangePasswordRequest request) {
        // Counted before the lock, so that refused requests do not queue for it
        AuthRateLimiter.PasswordAttempt attempt = rateLimiter.countPasswordChange(userId);
        User user = userRepository.findForUpdateById(userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        // No account has a password that long, and the encoder does not take it
        if (isTooLong(request.currentPassword())
            || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            // Not a 401, which the frontend takes as the end of the session
            throw new InvalidFieldException("currentPassword", "is incorrect");
        }
        rateLimiter.currentPasswordAccepted(attempt);

        String newPassword = request.newPassword();
        if (isTooLong(newPassword)) {
            throw new InvalidFieldException("newPassword", "is too long");
        }
        if (ObviousPasswords.contains(newPassword, user.getEmail())) {
            throw new InvalidFieldException("newPassword", "is too easy to guess");
        }
        if (newPassword.equals(request.currentPassword())) {
            throw new InvalidFieldException("newPassword", "must be different from the current password");
        }
        user.changePasswordHash(passwordEncoder.encode(newPassword));
        return refreshTokenService.replaceAll(userId);
    }

    public AuthSession refresh(String refreshToken) {
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(refreshToken);
        User user = userRepository.findById(rotation.userId())
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid refresh token"));

        return new AuthSession(
            tokenService.createAccessToken(user, rotation.familyId()),
            rotation.token());
    }

    public void logout(String refreshToken) {
        refreshTokenService.revoke(refreshToken);
    }

    // BCrypt takes up to 72 bytes, which can be fewer than 72 characters
    private static boolean isTooLong(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > 72;
    }
}
