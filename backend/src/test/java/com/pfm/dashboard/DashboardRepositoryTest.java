package com.pfm.dashboard;

import com.pfm.TestcontainersConfiguration;
import com.pfm.account.Account;
import com.pfm.account.AccountRepository;
import com.pfm.account.AccountType;
import com.pfm.category.Category;
import com.pfm.category.CategoryRepository;
import com.pfm.category.CategoryType;
import com.pfm.dashboard.dto.CategoryExpenseResponse;
import com.pfm.transaction.Transaction;
import com.pfm.transaction.TransactionRepository;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DashboardRepositoryTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);
    private static final LocalDate JUNE_FIRST = LocalDate.of(2026, 6, 1);
    private static final LocalDate JUNE_LAST = LocalDate.of(2026, 6, 30);

    @Autowired
    private DashboardRepository dashboardRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    private Owner ana;
    private Owner bia;

    @BeforeEach
    void createUsers() {
        userRepository.deleteAll();
        ana = createOwner("ana@example.com");
        bia = createOwner("bia@example.com");
    }

    @Test
    void sumsEachMonthAndTypeOfTheUserInsideThePeriod() {
        record(ana, ana.food(), "7.00", LocalDate.of(2025, 11, 30));
        record(ana, ana.salary(), "5.00", LocalDate.of(2025, 12, 31));
        record(ana, ana.salary(), "100.00", LocalDate.of(2026, 5, 1));
        record(ana, ana.salary(), "50.00", LocalDate.of(2026, 5, 31));
        record(ana, ana.food(), "30.00", LocalDate.of(2026, 5, 31));
        record(ana, ana.food(), "10.00", JUNE_FIRST);
        record(ana, ana.salary(), "200.00", TODAY);
        record(bia, bia.salary(), "1000.00", TODAY);

        List<MonthTypeTotal> totals = dashboardRepository.sumByMonthAndType(
            ana.userId(), LocalDate.of(2025, 12, 1), JUNE_LAST, TODAY);

        assertEquals(5, totals.size());
        assertEquals(Set.of(
            total(2025, 12, CategoryType.INCOME, "5.00"),
            total(2026, 5, CategoryType.INCOME, "150.00"),
            total(2026, 5, CategoryType.EXPENSE, "30.00"),
            total(2026, 6, CategoryType.INCOME, "200.00"),
            total(2026, 6, CategoryType.EXPENSE, "10.00")
        ), Set.copyOf(totals));
    }

    @Test
    void monthTotalsCountUntilTodayButNotTomorrow() {
        record(ana, ana.food(), "1.00", TODAY);
        record(ana, ana.food(), "400.00", TODAY.plusDays(1));

        assertEquals(List.of(total(2026, 6, CategoryType.EXPENSE, "1.00")),
            dashboardRepository.sumByMonthAndType(ana.userId(), JUNE_FIRST, JUNE_LAST, TODAY));
    }

    @Test
    void sumsTheExpensesOfThePeriodByCategoryLargestFirst() {
        Category rent = createCategory(ana.userId(), "Rent", CategoryType.EXPENSE, "#0000FF");
        record(ana, ana.food(), "10.00", JUNE_FIRST);
        record(ana, ana.food(), "15.50", TODAY);
        record(ana, rent, "900.00", JUNE_FIRST);
        record(ana, ana.salary(), "5000.00", JUNE_FIRST);
        record(ana, ana.food(), "70.00", JUNE_FIRST.minusDays(1));
        record(ana, ana.food(), "400.00", TODAY.plusDays(1));
        record(bia, bia.food(), "1000.00", TODAY);

        assertEquals(List.of(
            new CategoryExpenseResponse(rent.getId(), "Rent", "#0000FF", new BigDecimal("900.00")),
            new CategoryExpenseResponse(ana.food().getId(), "Food", "#FF0000", new BigDecimal("25.50"))
        ), dashboardRepository.sumExpensesByCategory(ana.userId(), JUNE_FIRST, JUNE_LAST, TODAY));
    }

    @Test
    void inactiveCategoryStillShowsItsExpenses() {
        record(ana, ana.food(), "10.00", TODAY);
        ana.food().deactivate();
        categoryRepository.save(ana.food());

        assertEquals(List.of(
            new CategoryExpenseResponse(ana.food().getId(), "Food", "#FF0000", new BigDecimal("10.00"))
        ), dashboardRepository.sumExpensesByCategory(ana.userId(), JUNE_FIRST, JUNE_LAST, TODAY));
    }

    @Test
    void aMonthAfterTodayHasNothingToSum() {
        LocalDate from = LocalDate.of(2026, 7, 1);
        LocalDate to = LocalDate.of(2026, 7, 31);
        record(ana, ana.food(), "10.00", from);

        assertEquals(List.of(), dashboardRepository.sumByMonthAndType(ana.userId(), from, to, TODAY));
        assertEquals(List.of(), dashboardRepository.sumExpensesByCategory(ana.userId(), from, to, TODAY));
    }

    private Owner createOwner(String email) {
        UUID userId = userRepository.save(new User("Name", email, "hash")).getId();
        Account account = accountRepository.save(
            new Account(userId, "Wallet", null, AccountType.CASH, BigDecimal.ZERO));
        return new Owner(userId, account.getId(),
            createCategory(userId, "Food", CategoryType.EXPENSE, "#FF0000"),
            createCategory(userId, "Salary", CategoryType.INCOME, "#00FF00"));
    }

    private Category createCategory(UUID userId, String name, CategoryType type, String color) {
        return categoryRepository.save(new Category(userId, name, type, color, "label", false));
    }

    private void record(Owner owner, Category category, String amount, LocalDate date) {
        transactionRepository.save(new Transaction(owner.userId(), owner.accountId(), category.getId(),
            category.getType(), "Entry", new BigDecimal(amount), date, null));
    }

    private static MonthTypeTotal total(int year, int month, CategoryType type, String amount) {
        return new MonthTypeTotal(year, month, type, new BigDecimal(amount));
    }

    private record Owner(UUID userId, UUID accountId, Category food, Category salary) {
    }
}
