package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Each token is forged from a real one of an active session, so that only the forgery refuses it
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ForgedTokenTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtDecoder jwtDecoder;

    private String header;
    private String payload;
    private String signature;

    @BeforeEach
    void signIn() throws Exception {
        userRepository.deleteAll();
        register("ana@example.com");
        register("bia@example.com");
        String response = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "ana@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        String token = JsonPath.read(response, "$.accessToken");

        String[] parts = token.split("\\.");
        header = parts[0];
        payload = parts[1];
        signature = parts[2];
        // The token the forgeries start from is accepted
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk());
    }

    @Test
    void refusesAChangedContentWithTheOriginalSignature() throws Exception {
        String content = new String(Base64.getUrlDecoder().decode(payload), StandardCharsets.UTF_8);
        String changed = content.replace(
            userId("ana@example.com").toString(), userId("bia@example.com").toString());
        assertNotEquals(content, changed);

        expectRefused(header + "." + encode(changed) + "." + signature);
    }

    @Test
    void refusesATokenSignedWithAnotherKey() throws Exception {
        NimbusJwtEncoder anotherKey = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(
            "a-secret-that-the-api-does-not-know".getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        // The same content, with the valid session
        JwtClaimsSet claims = JwtClaimsSet.builder()
            .claims(all -> all.putAll(
                jwtDecoder.decode(header + "." + payload + "." + signature).getClaims()))
            .build();
        JwsHeader hs256 = JwsHeader.with(MacAlgorithm.HS256).build();

        expectRefused(
            anotherKey.encode(JwtEncoderParameters.from(hs256, claims)).getTokenValue());
    }

    @Test
    void refusesATokenWithoutASignature() throws Exception {
        String unsigned = encode("""
            {"alg":"none"}""");

        expectRefused(unsigned + "." + payload + ".");
    }

    private void register(String email) throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Ana", "email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isCreated());
    }

    private UUID userId(String email) {
        return userRepository.findByEmail(email).orElseThrow().getId();
    }

    private void expectRefused(String token) throws Exception {
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.detail").value("Authentication required"));
    }

    private static String encode(String json) {
        return Base64.getUrlEncoder().withoutPadding()
            .encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }
}
