package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The login limits are the ones of application.yaml; the one of registration is raised for the
// other test classes, so it is put back here
@SpringBootTest(properties = "app.rate-limit.register-per-ip.max-attempts=10")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AuthRateLimitApiTest {

    private static final String RIGHT = "Test-passphrase-42";
    private static final String WRONG = "wrong-password";

    private static int addresses;

    @TestBean
    private Clock clock;

    @MockitoSpyBean
    private PasswordEncoder passwordEncoder;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    /** A new address in each test, since the counts outlive them. */
    private String ip;

    static Clock clock() {
        return new MutableClock();
    }

    @BeforeEach
    void createUser() throws Exception {
        userRepository.deleteAll();
        register("ana@example.com", newAddress()).andExpect(status().isCreated());
        ip = newAddress();
        clearInvocations(passwordEncoder);
    }

    @Test
    void refusesTheSixthFailureWithoutCheckingThePassword() throws Exception {
        for (int i = 0; i < 5; i++) {
            login("ana@example.com", WRONG, ip).andExpect(status().isUnauthorized());
        }
        clearInvocations(passwordEncoder);

        // Even with the right password
        login("ana@example.com", RIGHT, ip)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", "900"))
            .andExpect(jsonPath("$.detail").value("Too many attempts. Try again later."));
        verify(passwordEncoder, never()).matches(any(), any());

        // The owner, somewhere else, still gets in
        login("ana@example.com", RIGHT, newAddress()).andExpect(status().isOk());

        ((MutableClock) clock).advance(Duration.ofMinutes(15));
        login("ana@example.com", RIGHT, ip).andExpect(status().isOk());
    }

    @Test
    void leavesAnotherEmailFreeAtTheSameAddress() throws Exception {
        register("bia@example.com", newAddress()).andExpect(status().isCreated());
        for (int i = 0; i < 5; i++) {
            login("ana@example.com", WRONG, ip).andExpect(status().isUnauthorized());
        }
        login("ana@example.com", RIGHT, ip).andExpect(status().isTooManyRequests());

        login("bia@example.com", RIGHT, ip).andExpect(status().isOk());
    }

    @Test
    void startsOverAfterASuccessfulLogin() throws Exception {
        for (int round = 0; round < 2; round++) {
            for (int i = 0; i < 4; i++) {
                login("ana@example.com", WRONG, ip).andExpect(status().isUnauthorized());
            }
            login("ana@example.com", RIGHT, ip).andExpect(status().isOk());
        }
    }

    @Test
    void refusesAnAddressAfterThirtyFailures() throws Exception {
        for (int i = 0; i < 30; i++) {
            login("user" + i + "@example.com", WRONG, ip).andExpect(status().isUnauthorized());
        }

        login("ana@example.com", RIGHT, ip)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().exists("Retry-After"));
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
                    statuses.add(login("ana@example.com", WRONG, ip)
                        .andReturn().getResponse().getStatus());
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> request : requests) {
                request.get(30, TimeUnit.SECONDS);
            }
        }

        assertEquals(5, Collections.frequency(statuses, 401));
        assertEquals(15, Collections.frequency(statuses, 429));
        verify(passwordEncoder, times(5)).matches(any(), any());
    }

    @Test
    void refusesTheEleventhRegistrationFromAnAddress() throws Exception {
        for (int i = 0; i < 9; i++) {
            register("user" + i + "@example.com", ip).andExpect(status().isCreated());
        }
        // A refused email is an attempt too
        register("ana@example.com", ip).andExpect(status().isConflict());
        clearInvocations(passwordEncoder);

        register("late@example.com", ip)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", "3600"));
        verify(passwordEncoder, never()).encode(any());

        register("late@example.com", newAddress()).andExpect(status().isCreated());
    }

    private static String newAddress() {
        return "10.0.0." + ++addresses;
    }

    private ResultActions login(String email, String password, String from) throws Exception {
        return send("/api/v1/auth/login", """
            {"email": "%s", "password": "%s"}
            """.formatted(email, password), from);
    }

    private ResultActions register(String email, String from) throws Exception {
        return send("/api/v1/auth/register", """
            {"name": "Ana", "email": "%s", "password": "%s"}
            """.formatted(email, RIGHT), from);
    }

    private ResultActions send(String url, String body, String from) throws Exception {
        return mockMvc.perform(post(url)
            .with(request -> {
                request.setRemoteAddr(from);
                return request;
            })
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }
}
