package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.auth.dto.ChangePasswordRequest;
import com.pfm.auth.dto.LoginRequest;
import com.pfm.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PasswordChangeSessionTest {

    private static final String EMAIL = "carla@example.com";
    private static final String CURRENT = "Test-passphrase-42";
    private static final String NEW = "Another-passphrase-7";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuthService authService;

    @MockitoSpyBean
    private RefreshTokenService refreshTokenService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private final ExecutorService otherRequests = Executors.newFixedThreadPool(2);

    @BeforeEach
    void createUser() throws Exception {
        userRepository.deleteAll();
        register(EMAIL);
    }

    @AfterEach
    void stopThreads() {
        otherRequests.close();
    }

    @Test
    void endsEverySessionAndStartsOneForTheDeviceThatAsked() throws Exception {
        MvcResult phone = login(EMAIL, CURRENT);
        MvcResult laptop = login(EMAIL, CURRENT);

        MvcResult changed = change(accessToken(phone));

        assertEquals(204, changed.getResponse().getStatus());
        Cookie cookie = cookie(changed);
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.getSecure());
        assertEquals(401, refresh(cookie(phone)));
        assertEquals(401, refresh(cookie(laptop)));
        assertEquals(200, refresh(cookie));
    }

    @Test
    void leavesTheSessionsOfOtherUsers() throws Exception {
        register("bia@example.com");
        MvcResult other = login("bia@example.com", CURRENT);

        change(accessToken(login(EMAIL, CURRENT)));

        assertEquals(200, refresh(cookie(other)));
    }

    @Test
    void keepsTheSessionsWhenTheChangeIsRefused() throws Exception {
        MvcResult session = login(EMAIL, CURRENT);

        MvcResult refused = mockMvc.perform(put("/api/v1/users/me/password")
                .header("Authorization", "Bearer " + accessToken(session))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"currentPassword": "wrong-password", "newPassword": "%s"}
                    """.formatted(NEW)))
            .andExpect(status().isBadRequest())
            .andReturn();

        assertNull(refused.getResponse().getCookie(RefreshTokenCookie.NAME));
        assertEquals(200, refresh(cookie(session)));
    }

    @Test
    void changesNothingWhenTheSessionsCannotBeReplaced() throws Exception {
        MvcResult session = login(EMAIL, CURRENT);
        // Fails after the sessions were ended, inside the transaction of the change
        doAnswer(invocation -> {
            invocation.callRealMethod();
            throw new IllegalStateException("Failure after the sessions");
        }).when(refreshTokenService).replaceAll(any());

        assertThrows(Exception.class, () -> change(accessToken(session)));

        assertEquals(200, refresh(cookie(session)));
        login(EMAIL, CURRENT);
    }

    @Test
    void holdsBackLoginsAndRefreshesWithTheOldPasswordUntilTheChangeEnds() throws Exception {
        Cookie old = cookie(login(EMAIL, CURRENT));

        Running running = transaction().execute(status -> {
            authService.changePassword(userId(), new ChangePasswordRequest(CURRENT, NEW));
            return new Running(
                startAndExpectToWait(() -> loginStatus(EMAIL, CURRENT)),
                startAndExpectToWait(() -> refresh(old)));
        });

        assertEquals(401, running.first().get(30, TimeUnit.SECONDS));
        assertEquals(401, running.second().get(30, TimeUnit.SECONDS));
    }

    @Test
    void endsTheSessionOfALoginThatWasStillRunning() throws Exception {
        String accessToken = accessToken(login(EMAIL, CURRENT));

        Started started = transaction().execute(status -> {
            AuthSession session = authService.login(new LoginRequest(EMAIL, CURRENT), null);
            return new Started(session.refreshToken(),
                startAndExpectToWait(() -> change(accessToken).getResponse().getStatus()));
        });

        assertEquals(204, started.other().get(30, TimeUnit.SECONDS));
        assertEquals(401, refresh(new Cookie(RefreshTokenCookie.NAME, started.token())));
    }

    @Test
    void endsTheSessionOfARefreshThatWasStillRunning() throws Exception {
        MvcResult session = login(EMAIL, CURRENT);

        Started started = transaction().execute(status -> {
            String rotated = refreshTokenService.rotate(cookie(session).getValue()).token();
            return new Started(rotated, startAndExpectToWait(
                () -> change(accessToken(session)).getResponse().getStatus()));
        });

        assertEquals(204, started.other().get(30, TimeUnit.SECONDS));
        assertEquals(401, refresh(new Cookie(RefreshTokenCookie.NAME, started.token())));
    }

    // The same order in every path, user and then tokens, so that none can deadlock with another
    @Test
    void holdsBackALogoutWhileTheUserIsLocked() throws Exception {
        Cookie session = cookie(login(EMAIL, CURRENT));

        Future<Integer> logout = transaction().execute(status -> {
            userRepository.findForUpdateById(userId()).orElseThrow();
            return startAndExpectToWait(() -> logout(session));
        });

        assertEquals(204, logout.get(30, TimeUnit.SECONDS));
        assertEquals(401, refresh(session));
    }

    private record Running(Future<Integer> first, Future<Integer> second) {
    }

    private record Started(String token, Future<Integer> other) {
    }

    private interface Request {
        int status() throws Exception;
    }

    private Future<Integer> startAndExpectToWait(Request request) {
        Future<Integer> running = otherRequests.submit(request::status);
        assertThrows(TimeoutException.class, () -> running.get(1, TimeUnit.SECONDS));
        return running;
    }

    private TransactionTemplate transaction() {
        return new TransactionTemplate(transactionManager);
    }

    private UUID userId() {
        return userRepository.findByEmail(EMAIL).orElseThrow().getId();
    }

    private void register(String email) throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Carla", "email": "%s", "password": "%s"}
                    """.formatted(email, CURRENT)))
            .andExpect(status().isCreated());
    }

    private MvcResult login(String email, String password) throws Exception {
        MvcResult result = loginResult(email, password);
        assertEquals(200, result.getResponse().getStatus());
        return result;
    }

    private int loginStatus(String email, String password) throws Exception {
        return loginResult(email, password).getResponse().getStatus();
    }

    private MvcResult loginResult(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "%s", "password": "%s"}
                    """.formatted(email, password)))
            .andReturn();
    }

    private MvcResult change(String accessToken) throws Exception {
        return mockMvc.perform(put("/api/v1/users/me/password")
                .header("Authorization", "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"currentPassword": "%s", "newPassword": "%s"}
                    """.formatted(CURRENT, NEW)))
            .andReturn();
    }

    private int logout(Cookie cookie) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/logout").cookie(cookie))
            .andReturn().getResponse().getStatus();
    }

    private int refresh(Cookie cookie) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie))
            .andReturn().getResponse().getStatus();
    }

    private static Cookie cookie(MvcResult result) {
        return result.getResponse().getCookie(RefreshTokenCookie.NAME);
    }

    private static String accessToken(MvcResult result) throws Exception {
        return JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
    }
}
