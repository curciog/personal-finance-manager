package com.pfm.shared.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Clock;

@Configuration
@EnableConfigurationProperties(JwtProperties.class)
public class JwtConfig {

    /** The JWT_SECRET of .env.example: it is in the repository, so anyone can sign tokens with it. */
    private static final String EXAMPLE_SECRET = "change-me-with-at-least-32-characters";

    @Bean
    JwtEncoder jwtEncoder(JwtProperties properties) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(secretKey(properties)));
    }

    // "unchecked": the validators go as varargs, and Java cannot check an array of a generic type
    @SuppressWarnings("unchecked")
    @Bean
    JwtDecoder jwtDecoder(JwtProperties properties,
                          OAuth2TokenValidator<Jwt> sessionValidator,
                          Clock clock) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(secretKey(properties))
            .macAlgorithm(MacAlgorithm.HS256)
            .build();
        // The expiry by the same clock that dates the tokens
        JwtTimestampValidator timestamps = new JwtTimestampValidator();
        timestamps.setClock(clock);
        // Besides the usual checks of Spring, and with this one in the place of its own for the expiry
        decoder.setJwtValidator(
            JwtValidators.createDefaultWithValidators(timestamps, sessionValidator));
        return decoder;
    }

    private SecretKey secretKey(JwtProperties properties) {
        // contains, not equals: quotes or spaces around the value in .env reach us as part of it
        if (properties.secret().contains(EXAMPLE_SECRET)) {
            throw new IllegalStateException("""
                JWT_SECRET is still the example value of .env.example. That value is public, \
                so anyone could forge valid tokens with it. Generate your own with
                    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
                put the result in JWT_SECRET in your .env file and start the API again.""");
        }
        byte[] bytes = properties.secret().getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("JWT secret must have at least 32 bytes");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }
}
