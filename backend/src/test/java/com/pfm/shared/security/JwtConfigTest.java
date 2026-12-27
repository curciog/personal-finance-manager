package com.pfm.shared.security;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

import java.io.IOException;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtConfigTest {

    private static final OAuth2TokenValidator<Jwt> ANY_SESSION =
        jwt -> OAuth2TokenValidatorResult.success();

    private final JwtConfig config = new JwtConfig();

    @Test
    void refusesTheSecretOfTheExampleFileAndSaysWhatToDo() throws IOException {
        JwtProperties properties = properties(exampleSecret());

        IllegalStateException encoder =
            assertThrows(IllegalStateException.class, () -> config.jwtEncoder(properties));
        assertThrows(IllegalStateException.class, () -> config.jwtDecoder(properties, ANY_SESSION, Clock.systemUTC()));

        assertTrue(encoder.getMessage().contains("JWT_SECRET"));
        assertTrue(encoder.getMessage().contains("randomBytes"));
        assertTrue(encoder.getMessage().contains(".env file"));
    }

    @Test
    void refusesTheExampleSecretWithQuotesOrSpacesAroundIt() throws IOException {
        String example = exampleSecret();

        assertThrows(IllegalStateException.class, () -> config.jwtEncoder(properties("\"" + example + "\"")));
        assertThrows(IllegalStateException.class, () -> config.jwtEncoder(properties(example + " ")));
    }

    @Test
    void acceptsAGeneratedSecret() {
        JwtProperties properties = properties("0f9c2b7a4e1d8f3a6c5b0e9d2a7f4c1b8e3d6a9f0c5b2e7d");

        assertDoesNotThrow(() -> config.jwtEncoder(properties));
        assertDoesNotThrow(() -> config.jwtDecoder(properties, ANY_SESSION, Clock.systemUTC()));
    }

    @Test
    void stopsTheApplicationFromStartingWithTheExampleSecret() throws IOException {
        new ApplicationContextRunner()
            .withUserConfiguration(JwtConfig.class)
            .withPropertyValues(
                "app.jwt.secret=" + exampleSecret(), "app.jwt.access-token-ttl=15m")
            .run(context -> assertThat(context).getFailure()
                .rootCause()
                .hasMessageContaining("JWT_SECRET is still the example value"));
    }

    private static JwtProperties properties(String secret) {
        return new JwtProperties(secret, Duration.ofMinutes(15));
    }

    /** Read from the file itself, so that a new example value cannot slip past the check. */
    private static String exampleSecret() throws IOException {
        Properties example = new Properties();
        try (Reader file = Files.newBufferedReader(Path.of("..", ".env.example"))) {
            example.load(file);
        }
        return example.getProperty("JWT_SECRET");
    }
}
