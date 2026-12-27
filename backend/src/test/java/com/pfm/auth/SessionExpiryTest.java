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
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Clock;
import java.time.Duration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// With the clock of the test, which starts far from the real time and only moves when told to
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SessionExpiryTest {

    @TestBean
    private Clock clock;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    static Clock clock() {
        return new MutableClock();
    }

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
    void renewsASessionUntilItsSevenDaysEnd() throws Exception {
        Cookie cookie = cookie(login());

        advance(Duration.ofDays(7).minusSeconds(1));

        refresh(cookie, 200);
    }

    @Test
    void endsASessionAfterSevenDays() throws Exception {
        Cookie cookie = cookie(login());

        advance(Duration.ofDays(7));

        refresh(cookie, 401);
    }

    @Test
    void refusesAnAccessTokenAfterItsFifteenMinutesAndTheTolerance() throws Exception {
        String accessToken =
            JsonPath.read(login().getResponse().getContentAsString(), "$.accessToken");

        advance(Duration.ofMinutes(15));
        expectFromMe(accessToken, 200);

        // The last second of the 60 that Spring allows for clocks that differ
        advance(Duration.ofSeconds(60));
        expectFromMe(accessToken, 200);

        advance(Duration.ofSeconds(1));
        expectFromMe(accessToken, 401);
    }

    private void advance(Duration duration) {
        ((MutableClock) clock).advance(duration);
    }

    private MvcResult login() throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "ana@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isOk())
            .andReturn();
    }

    private void refresh(Cookie cookie, int expected) throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie))
            .andExpect(status().is(expected));
    }

    private void expectFromMe(String accessToken, int expected) throws Exception {
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
            .andExpect(status().is(expected));
    }

    private static Cookie cookie(MvcResult result) {
        return result.getResponse().getCookie(RefreshTokenCookie.NAME);
    }
}
