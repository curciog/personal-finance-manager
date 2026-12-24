package com.pfm.account;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.account.dto.UpdateAccountRequest;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.transaction.Transaction;
import com.pfm.transaction.TransactionRepository;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.invocation.InvocationOnMock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * A balance is the initial balance plus the movements, read by two queries. Each test commits a
 * change to both between those queries: the response must show the state before or after it, never
 * a mix of the two.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AccountBalanceSnapshotTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountService accountService;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoSpyBean
    private AccountMovements accountMovements;

    private UUID userId;
    private UUID accountId;
    private UUID categoryId;

    @BeforeEach
    void createAccountWithInitialBalance() {
        userRepository.deleteAll();
        userId = userRepository.save(new User("Ana", "ana@example.com", "not-used")).getId();
        accountId = accountService.create(userId,
            new CreateAccountRequest("Wallet", null, AccountType.CASH, new BigDecimal("100"))).id();
        categoryId = categoryService.create(userId,
            new CreateCategoryRequest("Pay", CategoryType.INCOME, "#111111", "payments")).id();
    }

    @Test
    void getDoesNotMixTwoStates() {
        changeBeforeTheMovementsAreRead();

        AccountResponse response = accountService.get(userId, accountId);

        assertBalanceBeforeTheChange(response);
    }

    @Test
    void listDoesNotMixTwoStates() {
        // The movements were already read, the accounts were not
        AtomicBoolean pending = new AtomicBoolean(true);
        doAnswer((InvocationOnMock invocation) -> {
            Object totals = invocation.callRealMethod();
            changeOnce(pending);
            return totals;
        }).when(accountMovements).totalsByAccount(any(), any());

        AccountResponse response = accountService.list(userId).getFirst();

        assertBalanceBeforeTheChange(response);
    }

    // The next three change nothing, so no UPDATE runs and the version check never does either

    @Test
    void repeatedDeactivationDoesNotMixTwoStates() {
        accountService.deactivate(userId, accountId);
        changeBeforeTheMovementsAreRead();

        assertBalanceBeforeTheChange(accountService.deactivate(userId, accountId));
    }

    @Test
    void repeatedActivationDoesNotMixTwoStates() {
        changeBeforeTheMovementsAreRead();

        assertBalanceBeforeTheChange(accountService.activate(userId, accountId));
    }

    @Test
    void updateWithTheSameValuesDoesNotMixTwoStates() {
        AccountResponse current = accountService.get(userId, accountId);
        changeBeforeTheMovementsAreRead();

        assertBalanceBeforeTheChange(accountService.update(userId, accountId, new UpdateAccountRequest(
            current.name(), current.description(), current.type(), current.initialBalance())));
    }

    @Test
    void aRealConflictIsReportedAsSuch() {
        changeBeforeTheMovementsAreRead();

        // The global handler answers 409 to this family of exceptions
        assertThrows(ConcurrencyFailureException.class, () -> accountService.deactivate(userId, accountId));
    }

    @Test
    void aRealConflictAnswers409() throws Exception {
        String credentials = """
            {"name": "Bia", "email": "bia@example.com", "password": "Password123"}
            """;
        mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON).content(credentials));
        String token = JsonPath.read(mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(credentials))
            .andReturn().getResponse().getContentAsString(), "$.accessToken");
        userId = userRepository.findByEmail("bia@example.com").orElseThrow().getId();
        accountId = accountService.create(userId,
            new CreateAccountRequest("Wallet", null, AccountType.CASH, BigDecimal.ZERO)).id();
        categoryId = categoryService.create(userId,
            new CreateCategoryRequest("Gift", CategoryType.INCOME, "#111111", "redeem")).id();
        changeBeforeTheMovementsAreRead();

        mockMvc.perform(patch("/api/v1/accounts/{id}/deactivate", accountId)
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("The data was changed by another request"));
    }

    /** For a method that reads the account first: the change lands before the second query. */
    private void changeBeforeTheMovementsAreRead() {
        AtomicBoolean pending = new AtomicBoolean(true);
        doAnswer(invocation -> {
            changeOnce(pending);
            return invocation.callRealMethod();
        }).when(accountMovements).totalsByAccount(any(), any());
    }

    /** In one commit: the initial balance goes from 100 to 200 and an income of 50 is added. */
    private void changeOnce(AtomicBoolean pending) {
        if (!pending.getAndSet(false)) {
            return;
        }
        CompletableFuture.runAsync(() -> new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
            accountService.update(userId, accountId,
                new UpdateAccountRequest("Wallet", null, AccountType.CASH, new BigDecimal("200")));
            transactionRepository.save(new Transaction(userId, accountId, categoryId, CategoryType.INCOME,
                "Pay", new BigDecimal("50"), LocalDate.of(2026, 1, 1), null));
        })).join();
    }

    private static void assertBalanceBeforeTheChange(AccountResponse response) {
        // The committed states are 100 and 250
        assertEquals(0, new BigDecimal("100").compareTo(response.currentBalance()),
            "current balance was " + response.currentBalance());
        assertEquals(0, new BigDecimal("100").compareTo(response.initialBalance()),
            "initial balance was " + response.initialBalance());
    }
}
