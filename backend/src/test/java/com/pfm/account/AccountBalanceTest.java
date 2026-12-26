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
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AccountBalanceTest {

    /**
     * Fixed at 22:00 of June 15 in Sao Paulo, when it is already June 16 in UTC. The tests give the
     * same result on any day, and a balance that ignored the clock or its zone would be wrong.
     */
    @TestBean
    private Clock clock;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;
    private String expenseId;
    private String incomeId;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-06-16T01:00:00Z"), ZoneId.of("America/Sao_Paulo"));
    }

    @BeforeEach
    void registerUser() throws Exception {
        userRepository.deleteAll();
        String credentials = """
            {"name": "Ana", "email": "ana@example.com", "password": "Test-passphrase-42"}
            """;
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials))
            .andExpect(status().isCreated());
        token = JsonPath.read(body(mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content(credentials))), "$.accessToken");

        String categories = body(send(get("/api/v1/categories")));
        expenseId = JsonPath.<List<String>>read(categories, "$[?(@.type == 'EXPENSE')].id").getFirst();
        incomeId = JsonPath.<List<String>>read(categories, "$[?(@.type == 'INCOME')].id").getFirst();
    }

    @Test
    void accountWithoutTransactionsKeepsTheInitialBalance() throws Exception {
        String account = createAccount("Wallet", "100.00");

        assertBalance("100.00", account);
    }

    @Test
    void incomeAddsAndExpenseSubtractsEvenBelowZero() throws Exception {
        String account = createAccount("Wallet", "100.00");

        record(account, incomeId, "50.25", today());
        assertBalance("150.25", account);

        record(account, expenseId, "200.00", today());
        assertBalance("-49.75", account);
    }

    @Test
    void countsUntilTodayButNotTomorrow() throws Exception {
        String account = createAccount("Wallet", "100.00");

        record(account, incomeId, "1.00", today().minusDays(1));
        record(account, incomeId, "2.00", today());
        record(account, incomeId, "400.00", today().plusDays(1));

        assertBalance("103.00", account);
    }

    @Test
    void updatingAndDeletingATransactionChangeTheBalance() throws Exception {
        String account = createAccount("Wallet", "100.00");
        String transaction = record(account, expenseId, "30.00", today());
        assertBalance("70.00", account);

        updateTransaction(transaction, account, "45.00");
        assertBalance("55.00", account);

        send(delete("/api/v1/transactions/{id}", transaction))
            .andExpect(status().isNoContent());
        assertBalance("100.00", account);
    }

    @Test
    void movingATransactionChangesBothAccounts() throws Exception {
        String from = createAccount("Wallet", "100.00");
        String to = createAccount("Bank", "500.00");
        String transaction = record(from, expenseId, "30.00", today());

        updateTransaction(transaction, to, "30.00");

        assertBalance("100.00", from);
        assertBalance("470.00", to);
    }

    @Test
    void listShowsTheBalanceOfEachAccount() throws Exception {
        String wallet = createAccount("Wallet", "100.00");
        String bank = createAccount("Bank", "500.00");
        createAccount("Zero", "7.00");
        record(wallet, expenseId, "30.00", today());
        record(bank, incomeId, "20.00", today());

        String list = body(send(get("/api/v1/accounts")));

        // The list is ordered by name
        assertEquals(List.of("Bank", "Wallet", "Zero"), JsonPath.<List<String>>read(list, "$[*].name"));
        assertAmount("520.00", JsonPath.read(list, "$[0].currentBalance"));
        assertAmount("70.00", JsonPath.read(list, "$[1].currentBalance"));
        assertAmount("7.00", JsonPath.read(list, "$[2].currentBalance"));
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private String createAccount(String name, String initialBalance) throws Exception {
        return JsonPath.read(body(send(post("/api/v1/accounts")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "%s", "type": "CASH", "initialBalance": %s}
                """.formatted(name, initialBalance)))), "$.id");
    }

    private String record(String account, String category, String amount, LocalDate date) throws Exception {
        return JsonPath.read(body(send(post("/api/v1/transactions")
            .contentType(MediaType.APPLICATION_JSON)
            .content(transaction(account, category, amount, date)))), "$.id");
    }

    private void updateTransaction(String id, String account, String amount) throws Exception {
        send(put("/api/v1/transactions/{id}", id)
            .contentType(MediaType.APPLICATION_JSON)
            .content(transaction(account, expenseId, amount, today())))
            .andExpect(status().isOk());
    }

    private static String transaction(String account, String category, String amount, LocalDate date) {
        return """
            {"accountId": "%s", "categoryId": "%s", "description": "Lunch",
             "amount": %s, "transactionDate": "%s"}
            """.formatted(account, category, amount, date);
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private static String body(ResultActions result) throws Exception {
        return result
            .andExpect(status().is2xxSuccessful())
            .andReturn().getResponse().getContentAsString();
    }

    private void assertBalance(String expected, String account) throws Exception {
        String response = body(send(get("/api/v1/accounts/{id}", account)));
        assertAmount(expected, JsonPath.read(response, "$.currentBalance"));
    }

    /** Compares the value only, since JSON may carry 100, 100.0 or 100.00. */
    private static void assertAmount(String expected, Number actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(new BigDecimal(actual.toString())),
            "expected " + expected + " but was " + actual);
    }
}
