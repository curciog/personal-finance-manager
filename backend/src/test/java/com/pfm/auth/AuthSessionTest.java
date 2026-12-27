package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AuthSessionTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtDecoder jwtDecoder;

    @BeforeEach
    void createUser() throws Exception {
        userRepository.deleteAll();
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                                {"name": "Ana", "email": "ana@example.com", "password": "Test-passphrase-42"}
                                """))
            .andExpect(status().isCreated());
    }

    @Test
    void loginSetsProtectedCookie() throws Exception {
        Cookie cookie = login();

        // Written out, so that a change of the name does not go unnoticed
        assertEquals("__Secure-refresh_token", cookie.getName());
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.getSecure());
        assertEquals("Strict", cookie.getAttribute("SameSite"));
        assertEquals("/api/v1/auth", cookie.getPath());
    }

    @Test
    void refreshRotatesToken() throws Exception {
        Cookie first = login();

        Cookie second = refresh(first);

        assertNotEquals(first.getValue(), second.getValue());
    }

    @Test
    void reusingOldTokenRevokesTheWholeFamily() throws Exception {
        Cookie first = login();
        Cookie second = refresh(first);

        expectRefreshRejected(first);
        expectRefreshRejected(second);
    }

    @Test
    void logoutRevokesToken() throws Exception {
        Cookie cookie = login();

        mockMvc.perform(post("/api/v1/auth/logout").cookie(cookie))
            .andExpect(status().isNoContent());

        expectRefreshRejected(cookie);
    }

    @Test
    void accessTokenKeepsTheSessionIdAfterARefresh() throws Exception {
        MvcResult login = loginResult();
        MvcResult refreshed = mockMvc.perform(post("/api/v1/auth/refresh")
                .cookie(login.getResponse().getCookie(RefreshTokenCookie.NAME)))
            .andExpect(status().isOk())
            .andReturn();

        assertNotNull(sessionId(login));
        assertEquals(sessionId(login), sessionId(refreshed));
    }

    @Test
    void eachLoginHasItsOwnSessionId() throws Exception {
        assertNotEquals(sessionId(loginResult()), sessionId(loginResult()));
    }

    @Test
    void unauthenticatedRequestReturnsProblemDetail() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.detail").value("Authentication required"));
    }

    private Cookie login() throws Exception {
        return loginResult().getResponse().getCookie(RefreshTokenCookie.NAME);
    }

    private MvcResult loginResult() throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                                {"email": "ana@example.com", "password": "Test-passphrase-42"}
                                """))
            .andExpect(status().isOk())
            .andReturn();
    }

    private String sessionId(MvcResult result) throws Exception {
        String token = JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
        return jwtDecoder.decode(token).getClaimAsString("sid");
    }

    private Cookie refresh(Cookie cookie) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie))
            .andExpect(status().isOk())
            .andReturn().getResponse().getCookie(RefreshTokenCookie.NAME);
    }

    private void expectRefreshRejected(Cookie cookie) throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie))
            .andExpect(status().isUnauthorized());
    }
}
