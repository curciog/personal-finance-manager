package com.pfm.account;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AccountTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
    }

    @Test
    void createdAccountAppearsInTheList() throws Exception {
        String token = registerAndLogin("ana@example.com");

        createAccount(token, "Wallet")
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").isNotEmpty())
            .andExpect(jsonPath("$.name").value("Wallet"));

        listAccounts(token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].name").value("Wallet"));
    }

    @Test
    void userDoesNotSeeAccountsOfAnotherUser() throws Exception {
        String ana = registerAndLogin("ana@example.com");
        String bia = registerAndLogin("bia@example.com");
        createAccount(ana, "Ana's wallet").andExpect(status().isCreated());
        createAccount(bia, "Bia's wallet").andExpect(status().isCreated());

        listAccounts(ana)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].name").value("Ana's wallet"));
        listAccounts(bia)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].name").value("Bia's wallet"));
    }

    @Test
    void rejectsRequestsWithoutToken() throws Exception {
        mockMvc.perform(get("/api/v1/accounts"))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/accounts")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Wallet", "type": "CASH"}
                    """))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsBlankName() throws Exception {
        String token = registerAndLogin("ana@example.com");

        createAccount(token, "   ")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors.length()").value(1))
            .andExpect(jsonPath("$.errors[0].field").value("name"));
    }

    @Test
    void updateChangesTheAccount() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAccountAndGetId(token, "Wallet");

        sendToAccount(put("/api/v1/accounts/{id}", id), token, """
            {"name": "Savings", "description": "Trip", "type": "SAVINGS", "initialBalance": -7.25}
            """)
            .andExpect(status().isOk());

        sendToAccount(get("/api/v1/accounts/{id}", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Savings"))
            .andExpect(jsonPath("$.description").value("Trip"))
            .andExpect(jsonPath("$.type").value("SAVINGS"))
            .andExpect(jsonPath("$.initialBalance").value(-7.25));
    }

    @Test
    void deactivatesAndReactivatesAccount() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAccountAndGetId(token, "Wallet");

        sendToAccount(patch("/api/v1/accounts/{id}/deactivate", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));
        sendToAccount(get("/api/v1/accounts/{id}", id), token)
            .andExpect(jsonPath("$.active").value(false));

        sendToAccount(patch("/api/v1/accounts/{id}/activate", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));
        sendToAccount(get("/api/v1/accounts/{id}", id), token)
            .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void anotherUserGetsNotFoundAndChangesNothing() throws Exception {
        String ana = registerAndLogin("ana@example.com");
        String bia = registerAndLogin("bia@example.com");
        String id = createAccountAndGetId(ana, "Wallet");

        sendToAccount(get("/api/v1/accounts/{id}", id), bia)
            .andExpect(status().isNotFound());
        sendToAccount(put("/api/v1/accounts/{id}", id), bia, """
            {"name": "Stolen", "type": "OTHER", "initialBalance": 0}
            """)
            .andExpect(status().isNotFound());
        sendToAccount(patch("/api/v1/accounts/{id}/deactivate", id), bia)
            .andExpect(status().isNotFound());

        sendToAccount(get("/api/v1/accounts/{id}", id), ana)
            .andExpect(jsonPath("$.name").value("Wallet"))
            .andExpect(jsonPath("$.type").value("CASH"))
            .andExpect(jsonPath("$.initialBalance").value(10.50))
            .andExpect(jsonPath("$.active").value(true));

        // activate only proves something on an inactive account
        sendToAccount(patch("/api/v1/accounts/{id}/deactivate", id), ana)
            .andExpect(status().isOk());
        sendToAccount(patch("/api/v1/accounts/{id}/activate", id), bia)
            .andExpect(status().isNotFound());
        sendToAccount(get("/api/v1/accounts/{id}", id), ana)
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void rejectsUpdateWithoutInitialBalance() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAccountAndGetId(token, "Wallet");

        sendToAccount(put("/api/v1/accounts/{id}", id), token, """
            {"name": "Savings", "type": "SAVINGS"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors.length()").value(1))
            .andExpect(jsonPath("$.errors[0].field").value("initialBalance"));

        sendToAccount(get("/api/v1/accounts/{id}", id), token)
            .andExpect(jsonPath("$.name").value("Wallet"))
            .andExpect(jsonPath("$.initialBalance").value(10.50));
    }

    @Test
    void savingAStaleCopyFails() throws Exception {
        String token = registerAndLogin("ana@example.com");
        UUID id = UUID.fromString(createAccountAndGetId(token, "Wallet"));
        UUID userId = userRepository.findByEmail("ana@example.com").orElseThrow().getId();

        Account first = accountRepository.findByIdAndUserId(id, userId).orElseThrow();
        Account second = accountRepository.findByIdAndUserId(id, userId).orElseThrow();
        first.update("First", null, AccountType.CASH, BigDecimal.ONE);
        second.update("Second", null, AccountType.CASH, BigDecimal.TEN);
        accountRepository.save(first);

        assertThrows(OptimisticLockingFailureException.class, () -> accountRepository.save(second));
        assertEquals("First", accountRepository.findByIdAndUserId(id, userId).orElseThrow().getName());
    }

    private String createAccountAndGetId(String token, String name) throws Exception {
        String response = createAccount(token, name)
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private ResultActions sendToAccount(MockHttpServletRequestBuilder request, String token)
        throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private ResultActions sendToAccount(MockHttpServletRequestBuilder request, String token, String body)
        throws Exception {
        return sendToAccount(request.contentType(MediaType.APPLICATION_JSON).content(body), token);
    }

    private String registerAndLogin(String email) throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Test user", "email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isCreated());

        String response = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.accessToken");
    }

    private ResultActions createAccount(String token, String name) throws Exception {
        return mockMvc.perform(post("/api/v1/accounts")
            .header("Authorization", "Bearer " + token)
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "%s", "type": "CASH", "initialBalance": 10.50}
                """.formatted(name)));
    }

    private ResultActions listAccounts(String token) throws Exception {
        return mockMvc.perform(get("/api/v1/accounts")
            .header("Authorization", "Bearer " + token));
    }
}
