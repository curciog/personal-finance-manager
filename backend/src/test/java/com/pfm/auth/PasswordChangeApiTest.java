package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PasswordChangeApiTest {

    private static final String EMAIL = "carla.souza@example.com";
    private static final String CURRENT = "Test-passphrase-42";
    private static final String NEW = "Another-passphrase-7";
    private static final String WRONG = "wrong-password";

    @TestBean
    private Clock clock;

    @MockitoSpyBean
    private PasswordEncoder passwordEncoder;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;

    static Clock clock() {
        return new MutableClock();
    }

    @BeforeEach
    void signIn() throws Exception {
        userRepository.deleteAll();
        token = registerAndLogin(EMAIL);
        clearInvocations(passwordEncoder);
    }

    @Test
    void changesThePassword() throws Exception {
        change(token, CURRENT, NEW).andExpect(status().isNoContent());

        login(EMAIL, CURRENT).andExpect(status().isUnauthorized());
        login(EMAIL, NEW).andExpect(status().isOk());
    }

    @Test
    void answersAWrongCurrentPasswordOnItsFieldAndNotAsAnEndedSession() throws Exception {
        change(token, WRONG, NEW)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors.length()").value(1))
            .andExpect(jsonPath("$.errors[0].field").value("currentPassword"))
            .andExpect(jsonPath("$.errors[0].message").value("is incorrect"));

        login(EMAIL, CURRENT).andExpect(status().isOk());
    }

    @ParameterizedTest
    @CsvSource({
        "PassWord123, is too easy to guess",
        "Carla.Souza@Example.COM, is too easy to guess",
        "Test-passphrase-42, must be different from the current password",
        "ééééééééééééééééééééééééééééééééééééé, is too long",
        "short, size must be between 8 and 72"
    })
    void refusesANewPasswordAgainstTheRules(String password, String message) throws Exception {
        change(token, CURRENT, password)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("newPassword"))
            .andExpect(jsonPath("$.errors[0].message").value(message));

        login(EMAIL, CURRENT).andExpect(status().isOk());
    }

    @Test
    void treatsAnOversizedCurrentPasswordAsAWrongOne() throws Exception {
        change(token, "é".repeat(40), NEW)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("currentPassword"));
    }

    @Test
    void refusesTheSixthAttemptAfterFiveWrongPasswordsOfTheUser() throws Exception {
        String other = registerAndLogin("bia@example.com");
        for (int i = 0; i < 5; i++) {
            change(token, WRONG, NEW).andExpect(status().isBadRequest());
        }
        clearInvocations(passwordEncoder);

        // Even with the right password
        change(token, CURRENT, NEW)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", "900"));
        verify(passwordEncoder, never()).matches(any(), any());

        change(other, CURRENT, NEW).andExpect(status().isNoContent());

        ((MutableClock) clock).advance(Duration.ofMinutes(15));
        change(token, CURRENT, NEW).andExpect(status().isNoContent());
    }

    @Test
    void countsOnlyWrongCurrentPasswords() throws Exception {
        for (int i = 0; i < 4; i++) {
            change(token, WRONG, NEW).andExpect(status().isBadRequest());
        }
        // Right current password, whether the new one is refused or accepted
        for (int i = 0; i < 6; i++) {
            change(token, CURRENT, "password123").andExpect(status().isBadRequest());
        }
        change(token, CURRENT, NEW).andExpect(status().isNoContent());
        // The change ended the session of the token
        String renewed = JsonPath.read(
            login(EMAIL, NEW).andReturn().getResponse().getContentAsString(), "$.accessToken");

        // The success does not forget the four failures: one more fills the limit
        change(renewed, WRONG, CURRENT).andExpect(status().isBadRequest());
        change(renewed, NEW, CURRENT).andExpect(status().isTooManyRequests());
    }

    @Test
    void checksNoMoreThanFivePasswordsSentAtOnce() throws Exception {
        List<Integer> statuses = Collections.synchronizedList(new ArrayList<>());
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService executor = Executors.newFixedThreadPool(20)) {
            List<Future<?>> requests = new ArrayList<>();
            for (int i = 0; i < 20; i++) {
                requests.add(executor.submit(() -> {
                    start.await();
                    statuses.add(change(token, WRONG, NEW).andReturn().getResponse().getStatus());
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> request : requests) {
                request.get(30, TimeUnit.SECONDS);
            }
        }

        assertEquals(5, Collections.frequency(statuses, 400));
        assertEquals(15, Collections.frequency(statuses, 429));
        verify(passwordEncoder, times(5)).matches(any(), any());
    }

    @Test
    void requiresASignedInUser() throws Exception {
        mockMvc.perform(put("/api/v1/users/me/password")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(CURRENT, NEW)))
            .andExpect(status().isUnauthorized());
    }

    private String registerAndLogin(String email) throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Carla", "email": "%s", "password": "%s"}
                    """.formatted(email, CURRENT)))
            .andExpect(status().isCreated());
        String response = login(email, CURRENT)
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.accessToken");
    }

    private ResultActions login(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email": "%s", "password": "%s"}
                """.formatted(email, password)));
    }

    private ResultActions change(String accessToken, String current, String next) throws Exception {
        return mockMvc.perform(put("/api/v1/users/me/password")
            .header("Authorization", "Bearer " + accessToken)
            .contentType(MediaType.APPLICATION_JSON)
            .characterEncoding("UTF-8")
            .content(body(current, next)));
    }

    private static String body(String current, String next) {
        return """
            {"currentPassword": "%s", "newPassword": "%s"}
            """.formatted(current, next);
    }
}
