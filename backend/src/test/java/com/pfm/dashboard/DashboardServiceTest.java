package com.pfm.dashboard;

import com.pfm.TestcontainersConfiguration;
import com.pfm.account.AccountService;
import com.pfm.account.AccountType;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.dashboard.dto.CategoryExpenseResponse;
import com.pfm.dashboard.dto.DashboardResponse;
import com.pfm.dashboard.dto.MonthlyTotalResponse;
import com.pfm.transaction.Transaction;
import com.pfm.transaction.TransactionRepository;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DashboardServiceTest {

    private static final YearMonth JUNE = YearMonth.of(2026, 6);
    private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);

    /** Fixed at 22:00 of June 15 in Sao Paulo, when it is already June 16 in UTC. */
    @TestBean
    private Clock clock;

    @Autowired
    private DashboardService dashboardService;

    @MockitoSpyBean
    private AccountService accountService;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private UserRepository userRepository;

    private UUID userId;
    private UUID wallet;
    private UUID food;
    private UUID salary;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-06-16T01:00:00Z"), ZoneId.of("America/Sao_Paulo"));
    }

    @BeforeEach
    void createUser() {
        userRepository.deleteAll();
        userId = userRepository.save(new User("Ana", "ana@example.com", "not-used")).getId();
        wallet = createAccount("Wallet", "100.00");
        food = createCategory("Food", CategoryType.EXPENSE, "#FF0000");
        salary = createCategory("Salary", CategoryType.INCOME, "#00FF00");
    }

    @Test
    void totalBalanceAddsEveryAccountIncludingInactiveOnes() {
        UUID old = createAccount("Old", "30.00");
        record(wallet, salary, CategoryType.INCOME, "50.00", TODAY);
        record(old, food, CategoryType.EXPENSE, "5.00", TODAY);
        record(wallet, salary, CategoryType.INCOME, "1000.00", TODAY.plusDays(1));
        accountService.deactivate(userId, old);

        assertAmount("175.00", dashboardService.get(userId, JUNE).totalBalance());
    }

    @Test
    void seriesHasSixMonthsWithZeroWhereNothingHappened() {
        record(wallet, food, CategoryType.EXPENSE, "7.00", LocalDate.of(2025, 12, 31));
        record(wallet, salary, CategoryType.INCOME, "100.00", LocalDate.of(2026, 1, 1));
        record(wallet, food, CategoryType.EXPENSE, "40.00", LocalDate.of(2026, 3, 10));
        record(wallet, salary, CategoryType.INCOME, "200.00", TODAY);
        record(wallet, food, CategoryType.EXPENSE, "250.00", TODAY);

        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertEquals(List.of(
            monthly(1, "100.00", "0"),
            monthly(2, "0", "0"),
            monthly(3, "0", "40.00"),
            monthly(4, "0", "0"),
            monthly(5, "0", "0"),
            monthly(6, "200.00", "250.00")
        ), response.monthlyTotals());
        assertEquals(JUNE, response.month());
        assertAmount("200.00", response.income());
        assertAmount("250.00", response.expense());
        assertAmount("-50.00", response.result());
    }

    @Test
    void aPastMonthShowsItsOwnNumbersAndTheBalanceOfToday() {
        record(wallet, food, CategoryType.EXPENSE, "40.00", LocalDate.of(2026, 3, 31));
        record(wallet, food, CategoryType.EXPENSE, "10.00", TODAY);

        DashboardResponse response = dashboardService.get(userId, YearMonth.of(2026, 3));

        assertEquals(YearMonth.of(2025, 10), response.monthlyTotals().getFirst().month());
        assertEquals(YearMonth.of(2026, 3), response.monthlyTotals().getLast().month());
        assertAmount("40.00", response.expense());
        assertAmount("-40.00", response.result());
        assertEquals(List.of(expense(food, "Food", "#FF0000", "40.00")), response.expensesByCategory());
        assertAmount("50.00", response.totalBalance());
    }

    @Test
    void categoriesComeLargestFirstAndAddUpToTheExpense() {
        UUID rent = createCategory("Rent", CategoryType.EXPENSE, "#0000FF");
        record(wallet, food, CategoryType.EXPENSE, "10.00", LocalDate.of(2026, 6, 1));
        record(wallet, food, CategoryType.EXPENSE, "15.50", TODAY);
        record(wallet, rent, CategoryType.EXPENSE, "900.00", TODAY);
        record(wallet, salary, CategoryType.INCOME, "5000.00", TODAY);
        // The money was spent, so an inactive category still shows
        categoryService.deactivate(userId, food);

        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertEquals(List.of(
            expense(rent, "Rent", "#0000FF", "900.00"),
            expense(food, "Food", "#FF0000", "25.50")
        ), response.expensesByCategory());
        assertAmount("925.50", response.expense());
    }

    @Test
    void aMonthWithoutTransactionsIsAllZero() {
        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertAmount("100.00", response.totalBalance());
        assertAmount("0", response.income());
        assertAmount("0", response.expense());
        assertAmount("0", response.result());
        assertEquals(List.of(), response.expensesByCategory());
        assertEquals(6, response.monthlyTotals().size());
    }

    @Test
    void doesNotMixTwoStates() {
        // An expense is committed after the balances were read and before the other queries
        AtomicBoolean pending = new AtomicBoolean(true);
        doAnswer(invocation -> {
            Object accounts = invocation.callRealMethod();
            if (pending.getAndSet(false)) {
                CompletableFuture.runAsync(
                    () -> record(wallet, food, CategoryType.EXPENSE, "30.00", TODAY)).join();
            }
            return accounts;
        }).when(accountService).list(any());

        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertFalse(pending.get(), "the concurrent change never ran");
        assertAmount("100.00", response.totalBalance());
        assertAmount("0", response.expense());
        assertEquals(List.of(), response.expensesByCategory());
        assertFalse(response.hasTransactions());
    }

    @Test
    void anInactiveAccountIsStillAnAccount() {
        accountService.deactivate(userId, wallet);

        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertTrue(response.hasAccounts());
        assertFalse(response.hasTransactions());
    }

    @Test
    void aTransactionDatedAheadIsStillATransaction() {
        record(wallet, food, CategoryType.EXPENSE, "30.00", TODAY.plusYears(1));

        DashboardResponse response = dashboardService.get(userId, JUNE);

        assertTrue(response.hasTransactions());
        assertAmount("0", response.expense());
    }

    private UUID createAccount(String name, String initialBalance) {
        return accountService.create(userId,
            new CreateAccountRequest(name, null, AccountType.CASH, new BigDecimal(initialBalance))).id();
    }

    private UUID createCategory(String name, CategoryType type, String color) {
        return categoryService.create(userId, new CreateCategoryRequest(name, type, color, "label")).id();
    }

    private void record(UUID accountId, UUID categoryId, CategoryType type, String amount, LocalDate date) {
        transactionRepository.save(new Transaction(userId, accountId, categoryId, type, "Entry",
            new BigDecimal(amount), date, null));
    }

    private static MonthlyTotalResponse monthly(int month, String income, String expense) {
        return new MonthlyTotalResponse(
            YearMonth.of(2026, month), new BigDecimal(income), new BigDecimal(expense));
    }

    private static CategoryExpenseResponse expense(UUID categoryId, String name, String color, String total) {
        return new CategoryExpenseResponse(categoryId, name, color, new BigDecimal(total));
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), "amount was " + actual);
    }
}
