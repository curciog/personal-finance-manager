package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SessionValidationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockitoSpyBean
    private RefreshTokenService refreshTokenService;

    private UUID userId;

    @BeforeEach
    void createUser() throws Exception {
        userRepository.deleteAll();
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Ana", "email": "ana@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isCreated());
        userId = userRepository.findAll().stream().map(User::getId).findFirst().orElseThrow();
    }

    @Test
    void acceptsTheTokensFromBeforeAndAfterARefresh() throws Exception {
        MvcResult login = login();

        MvcResult refreshed = refresh(login);

        expectAccepted(accessToken(login));
        expectAccepted(accessToken(refreshed));
    }

    @Test
    void refusesTheTokensAfterARefreshTokenIsUsedTwice() throws Exception {
        MvcResult login = login();
        MvcResult refreshed = refresh(login);

        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie(login)))
            .andExpect(status().isUnauthorized());

        expectRefused(accessToken(login));
        expectRefused(accessToken(refreshed));
    }

    @Test
    void refusesTheTokenAfterALogout() throws Exception {
        MvcResult login = login();
        MvcResult other = login();

        mockMvc.perform(post("/api/v1/auth/logout").cookie(cookie(login)))
            .andExpect(status().isNoContent());

        expectRefused(accessToken(login));
        expectAccepted(accessToken(other));
    }

    @Test
    void endsTheSessionOfTheCookieSentWithALogin() throws Exception {
        MvcResult first = login();

        MvcResult second = mockMvc.perform(loginRequest("Test-passphrase-42").cookie(cookie(first)))
            .andExpect(status().isOk())
            .andReturn();

        expectRefused(accessToken(first));
        expectRefreshRefused(first);
        expectAccepted(accessToken(second));
        expectAccepted(accessToken(refresh(second)));
    }

    @Test
    void keepsTheOtherSessionsAfterALoginWithoutCookie() throws Exception {
        MvcResult first = login();

        login();

        expectAccepted(accessToken(first));
        refresh(first);
    }

    @Test
    void endsOnlyTheSessionOfThisBrowserWhenAnotherUserLogsIn() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Bia", "email": "bia@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isCreated());
        MvcResult biaHere = login("bia@example.com");
        MvcResult biaElsewhere = login("bia@example.com");

        MvcResult ana = mockMvc.perform(loginRequest("Test-passphrase-42").cookie(cookie(biaHere)))
            .andExpect(status().isOk())
            .andReturn();

        expectRefused(accessToken(biaHere));
        expectRefreshRefused(biaHere);
        expectAccepted(accessToken(biaElsewhere));
        refresh(biaElsewhere);
        expectAccepted(accessToken(ana));
    }

    @Test
    void keepsTheSessionOfTheCookieWhenTheLoginFails() throws Exception {
        MvcResult session = login();

        mockMvc.perform(loginRequest("wrong-password").cookie(cookie(session)))
            .andExpect(status().isUnauthorized());

        expectAccepted(accessToken(session));
        refresh(session);
    }

    @Test
    void keepsTheSessionOfTheCookieWhenTheNewOneCannotBeCreated() throws Exception {
        MvcResult session = login();
        // Fails after the session of the cookie was ended, inside the transaction of the login
        doThrow(new IllegalStateException("Failure after the old session"))
            .when(refreshTokenService).create(any());

        assertThrows(Exception.class,
            () -> mockMvc.perform(loginRequest("Test-passphrase-42").cookie(cookie(session))));

        expectAccepted(accessToken(session));
        refresh(session);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "unknown-token"})
    void logsInWithACookieOfNoSession(String value) throws Exception {
        MvcResult login = mockMvc.perform(loginRequest("Test-passphrase-42")
                .cookie(new Cookie(RefreshTokenCookie.NAME, value)))
            .andExpect(status().isOk())
            .andReturn();

        expectAccepted(accessToken(login));
    }

    @Test
    void refusesEveryEarlierTokenAfterAPasswordChange() throws Exception {
        MvcResult phone = login();
        MvcResult laptop = login();

        MvcResult changed = mockMvc.perform(put("/api/v1/users/me/password")
                .header("Authorization", "Bearer " + accessToken(phone))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"currentPassword": "Test-passphrase-42", "newPassword": "Another-passphrase-7"}
                    """))
            .andExpect(status().isNoContent())
            .andReturn();

        expectRefused(accessToken(phone));
        expectRefused(accessToken(laptop));
        // The device that asked goes on with the cookie of the answer
        expectAccepted(accessToken(refresh(changed)));
    }

    @Test
    void refusesTheTokenOfAnExpiredSession() throws Exception {
        UUID familyId = UUID.randomUUID();
        refreshTokenRepository.save(
            new RefreshToken(userId, "expired", familyId, Instant.now().minusSeconds(1)));

        expectRefused(tokenWith(familyId.toString()));
    }

    // The session check is added to the usual ones of Spring, and does not replace them
    @Test
    void refusesAnExpiredTokenOfAnActiveSession() throws Exception {
        UUID familyId = UUID.randomUUID();
        refreshTokenRepository.save(
            new RefreshToken(userId, "active", familyId, Instant.now().plusSeconds(3600)));

        expectAccepted(tokenWith(familyId.toString()));
        // Past the 60 seconds that Spring allows for clocks that differ
        expectRefused(tokenWith(familyId.toString(), Instant.now().minusSeconds(120)));
    }

    @ParameterizedTest
    @MethodSource("invalidSessionIds")
    void refusesATokenWithoutAValidSessionId(Object sid) throws Exception {
        expectRefused(tokenWith(sid));
    }

    static Stream<Object> invalidSessionIds() {
        return Stream.of(
            null, "", "not-a-uuid", 42, true, List.of(UUID.randomUUID().toString()),
            UUID.randomUUID().toString());
    }

    /** Signed by the API, so that only the session can be the reason to refuse it. */
    private String tokenWith(Object sid) {
        return tokenWith(sid, Instant.now().plusSeconds(60));
    }

    private String tokenWith(Object sid, Instant expiresAt) {
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
            .subject(userId.toString())
            .issuedAt(expiresAt.minusSeconds(60))
            .expiresAt(expiresAt);
        if (sid != null) {
            claims.claim("sid", sid);
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }

    private void expectAccepted(String accessToken) throws Exception {
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
            .andExpect(status().isOk());
    }

    private void expectRefused(String accessToken) throws Exception {
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.detail").value("Authentication required"));
    }

    private MvcResult login() throws Exception {
        return mockMvc.perform(loginRequest("Test-passphrase-42"))
            .andExpect(status().isOk())
            .andReturn();
    }

    private MvcResult login(String email) throws Exception {
        return mockMvc.perform(loginRequest(email, "Test-passphrase-42"))
            .andExpect(status().isOk())
            .andReturn();
    }

    private static MockHttpServletRequestBuilder loginRequest(String password) {
        return loginRequest("ana@example.com", password);
    }

    private static MockHttpServletRequestBuilder loginRequest(String email, String password) {
        return post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email": "%s", "password": "%s"}
                """.formatted(email, password));
    }

    private void expectRefreshRefused(MvcResult session) throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie(session)))
            .andExpect(status().isUnauthorized());
    }

    private MvcResult refresh(MvcResult session) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie(session)))
            .andExpect(status().isOk())
            .andReturn();
    }

    private static Cookie cookie(MvcResult result) {
        return result.getResponse().getCookie(RefreshTokenCookie.NAME);
    }

    private static String accessToken(MvcResult result) throws Exception {
        return JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
    }
}
