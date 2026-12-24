package com.pfm.transaction;

import com.pfm.TestcontainersConfiguration;
import com.pfm.account.Account;
import com.pfm.account.AccountRepository;
import com.pfm.account.AccountType;
import com.pfm.category.Category;
import com.pfm.category.CategoryRepository;
import com.pfm.category.CategoryType;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class TransactionTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    private Owner ana;

    @BeforeEach
    void createOwner() {
        userRepository.deleteAll();
        ana = createOwner("ana@example.com");
    }

    @Test
    void savesAndReadsBackATransaction() {
        UUID id = transactionRepository.save(expense(ana, ana.accountId(), "12.34")).getId();

        Transaction found = transactionRepository.findByIdAndUserId(id, ana.userId()).orElseThrow();

        assertEquals(ana.accountId(), found.getAccountId());
        assertEquals(ana.categoryId(), found.getCategoryId());
        assertEquals(CategoryType.EXPENSE, found.getType());
        assertEquals("Lunch", found.getDescription());
        assertEquals(new BigDecimal("12.34"), found.getAmount());
        assertEquals(LocalDate.of(2026, 12, 23), found.getTransactionDate());
        assertEquals("With the team", found.getNotes());
    }

    @Test
    void refusesAnotherUsersAccount() {
        Owner bia = createOwner("bia@example.com");

        assertRefusedBy("fk_financial_transaction_account", expense(ana, bia.accountId(), "1.00"));
    }

    @Test
    void refusesACategoryOfTheOtherType() {
        Transaction income = new Transaction(ana.userId(), ana.accountId(), ana.categoryId(), CategoryType.INCOME,
            "Salary", BigDecimal.ONE, LocalDate.of(2026, 12, 23), null);

        assertRefusedBy("fk_financial_transaction_category", income);
    }

    @Test
    void refusesZeroAmount() {
        assertRefusedBy("ck_financial_transaction_amount", expense(ana, ana.accountId(), "0.00"));
    }

    @Test
    void usersWithTransactionsCanStillBeDeleted() {
        Owner bia = createOwner("bia@example.com");
        transactionRepository.save(expense(ana, ana.accountId(), "1.00"));
        transactionRepository.save(expense(bia, bia.accountId(), "2.00"));

        assertDoesNotThrow(() -> userRepository.deleteAll());

        assertEquals(0, userRepository.count());
    }

    private Owner createOwner(String email) {
        UUID userId = userRepository.save(new User("Test user", email, "not-used")).getId();
        UUID accountId = accountRepository
            .save(new Account(userId, "Wallet", null, AccountType.CASH, BigDecimal.ZERO))
            .getId();
        UUID categoryId = categoryRepository
            .save(new Category(userId, "Food", CategoryType.EXPENSE, "#111111", "restaurant", false))
            .getId();
        return new Owner(userId, accountId, categoryId);
    }

    private static Transaction expense(Owner owner, UUID accountId, String amount) {
        return new Transaction(owner.userId(), accountId, owner.categoryId(), CategoryType.EXPENSE,
            "Lunch", new BigDecimal(amount), LocalDate.of(2026, 12, 23), "With the team");
    }

    /** Checks the constraint name, so the save cannot be refused for some other reason. */
    private void assertRefusedBy(String constraint, Transaction transaction) {
        DataIntegrityViolationException error = assertThrows(DataIntegrityViolationException.class,
            () -> transactionRepository.save(transaction));

        assertTrue(error.getMessage().contains(constraint), error.getMessage());
    }

    private record Owner(UUID userId, UUID accountId, UUID categoryId) {
    }
}
