package com.pfm.transaction;

import com.pfm.TestcontainersConfiguration;
import com.pfm.account.AccountService;
import com.pfm.account.AccountType;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.transaction.dto.CreateTransactionRequest;
import com.pfm.transaction.dto.UpdateTransactionRequest;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Deactivating an account or category and saving a transaction on it must happen one after the
 * other. Each test keeps the first operation uncommitted and checks that the second one waits.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class TransactionConcurrencyTest {

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private AccountService accountService;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private UUID userId;
    private UUID accountId;
    private UUID categoryId;

    @BeforeEach
    void createOwner() {
        userRepository.deleteAll();
        userId = userRepository.save(new User("Ana", "ana@example.com", "not-used")).getId();
        accountId = createAccount();
        categoryId = categoryService.create(userId,
            new CreateCategoryRequest("Food", CategoryType.EXPENSE, "#111111", "restaurant")).id();
    }

    @Test
    void createIsRefusedAfterAConcurrentAccountDeactivation() throws Exception {
        String outcome = secondWaitsForFirst(
            () -> accountService.deactivate(userId, accountId),
            () -> transactionService.create(userId, newTransaction(accountId)));

        assertEquals("Account is inactive", outcome);
        assertEquals(0, savedTransactions());
    }

    @Test
    void createIsRefusedAfterAConcurrentCategoryDeactivation() throws Exception {
        String outcome = secondWaitsForFirst(
            () -> categoryService.deactivate(userId, categoryId),
            () -> transactionService.create(userId, newTransaction(accountId)));

        assertEquals("Category is inactive", outcome);
        assertEquals(0, savedTransactions());
    }

    @Test
    void movingIsRefusedAfterAConcurrentAccountDeactivation() throws Exception {
        UUID id = transactionService.create(userId, newTransaction(accountId)).id();
        UUID other = createAccount();

        String outcome = secondWaitsForFirst(
            () -> accountService.deactivate(userId, other),
            () -> transactionService.update(userId, id, new UpdateTransactionRequest(
                other, categoryId, "Moved", BigDecimal.ONE, LocalDate.of(2026, 1, 1), null)));

        assertEquals("Account is inactive", outcome);
        assertEquals(accountId, transactionService.get(userId, id).accountId());
    }

    @Test
    void accountDeactivationWaitsForAnInProgressCreate() throws Exception {
        String outcome = secondWaitsForFirst(
            () -> transactionService.create(userId, newTransaction(accountId)),
            () -> accountService.deactivate(userId, accountId));

        assertEquals("done", outcome);
        assertEquals(1, savedTransactions());
    }

    @Test
    void categoryDeactivationWaitsForAnInProgressCreate() throws Exception {
        String outcome = secondWaitsForFirst(
            () -> transactionService.create(userId, newTransaction(accountId)),
            () -> categoryService.deactivate(userId, categoryId));

        assertEquals("done", outcome);
        assertEquals(1, savedTransactions());
    }

    /** Returns "done" or the reason why the second operation was refused. */
    private String secondWaitsForFirst(Runnable first, Runnable second) throws Exception {
        CompletableFuture<String> result = new TransactionTemplate(transactionManager).execute(tx -> {
            first.run();
            entityManager.flush();
            int firstPid = jdbcTemplate.queryForObject("select pg_backend_pid()", Integer.class);

            CompletableFuture<String> pending = CompletableFuture.supplyAsync(() -> {
                try {
                    second.run();
                    return "done";
                } catch (ResponseStatusException e) {
                    return e.getReason();
                }
            });
            awaitBlockedBy(firstPid, pending);
            return pending;
        });
        return result.get(10, TimeUnit.SECONDS);
    }

    private void awaitBlockedBy(int blockerPid, CompletableFuture<?> pending) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < deadline && !pending.isDone()) {
            jdbcTemplate.execute("select pg_stat_clear_snapshot()");
            if (jdbcTemplate.queryForObject(
                "select count(*) from pg_stat_activity where ? = any(pg_blocking_pids(pid))",
                Integer.class, blockerPid) > 0) {
                return;
            }
            Thread.onSpinWait();
        }
        throw new AssertionError("The second operation did not wait for the first one");
    }

    private UUID createAccount() {
        return accountService.create(userId,
            new CreateAccountRequest("Wallet", null, AccountType.CASH, BigDecimal.ZERO)).id();
    }

    private CreateTransactionRequest newTransaction(UUID account) {
        return new CreateTransactionRequest(
            account, categoryId, "Lunch", BigDecimal.ONE, LocalDate.of(2026, 1, 1), null);
    }

    private int savedTransactions() {
        return jdbcTemplate.queryForObject("select count(*) from financial_transaction", Integer.class);
    }
}
