package com.pfm.account;

import com.pfm.TestcontainersConfiguration;
import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.account.dto.UpdateAccountRequest;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.transaction.TransactionService;
import com.pfm.transaction.dto.CreateTransactionRequest;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.invocation.InvocationOnMock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

/**
 * A balance is the initial balance plus the movements, read by two queries. Each test commits a
 * change to both between those queries: the response must show the state before or after it, never
 * a mix of the two.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class AccountBalanceSnapshotTest {

    @Autowired
    private AccountService accountService;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private TransactionService transactionService;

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
        // The account was already read, the movements were not
        AtomicBoolean pending = new AtomicBoolean(true);
        doAnswer(invocation -> {
            changeOnce(pending);
            return invocation.callRealMethod();
        }).when(accountMovements).totalsByAccount(any(), any());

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

    /** In one commit: the initial balance goes from 100 to 200 and an income of 50 is added. */
    private void changeOnce(AtomicBoolean pending) {
        if (!pending.getAndSet(false)) {
            return;
        }
        CompletableFuture.runAsync(() -> new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
            accountService.update(userId, accountId,
                new UpdateAccountRequest("Wallet", null, AccountType.CASH, new BigDecimal("200")));
            transactionService.create(userId, new CreateTransactionRequest(
                accountId, categoryId, "Pay", new BigDecimal("50"), LocalDate.of(2026, 1, 1), null));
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
