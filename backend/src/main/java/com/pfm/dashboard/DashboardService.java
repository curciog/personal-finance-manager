package com.pfm.dashboard;

import com.pfm.account.AccountService;
import com.pfm.account.dto.AccountResponse;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.dashboard.dto.CategoryExpenseResponse;
import com.pfm.dashboard.dto.DashboardResponse;
import com.pfm.dashboard.dto.MonthlyTotalResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class DashboardService {

    private static final int MONTHS_IN_SERIES = 6;

    private final DashboardRepository dashboardRepository;
    private final AccountService accountService;
    private final CategoryService categoryService;
    private final Clock clock;

    public DashboardService(DashboardRepository dashboardRepository, AccountService accountService,
                            CategoryService categoryService, Clock clock) {
        this.dashboardRepository = dashboardRepository;
        this.accountService = accountService;
        this.categoryService = categoryService;
        this.clock = clock;
    }

    // Repeatable read: the response combines several queries, which must see the same committed state
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public DashboardResponse get(UUID userId, YearMonth month) {
        LocalDate today = LocalDate.now(clock);
        List<AccountResponse> accounts = accountService.list(userId);
        List<MonthlyTotalResponse> monthlyTotals = monthlyTotals(userId, month, today);
        MonthlyTotalResponse requested = monthlyTotals.getLast();

        return new DashboardResponse(
            month,
            totalBalance(accounts),
            requested.income(),
            requested.expense(),
            requested.income().subtract(requested.expense()),
            expensesByCategory(userId, month, today),
            monthlyTotals,
            !accounts.isEmpty(),
            dashboardRepository.existsByUserId(userId));
    }

    // Today's balance, whatever the requested month: the same numbers as the accounts screen
    private static BigDecimal totalBalance(List<AccountResponse> accounts) {
        return accounts.stream()
            .map(AccountResponse::currentBalance)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** The months that end at the given one, oldest first. */
    private List<MonthlyTotalResponse> monthlyTotals(UUID userId, YearMonth last, LocalDate today) {
        YearMonth first = last.minusMonths(MONTHS_IN_SERIES - 1);
        Map<YearMonth, Map<CategoryType, BigDecimal>> totals = dashboardRepository
            .sumByMonthAndType(userId, first.atDay(1), last.atEndOfMonth(), today).stream()
            .collect(Collectors.groupingBy(
                total -> YearMonth.of(total.year(), total.month()),
                Collectors.toMap(MonthTypeTotal::type, MonthTypeTotal::total)));

        return Stream.iterate(first, month -> month.plusMonths(1))
            .limit(MONTHS_IN_SERIES)
            .map(month -> {
                Map<CategoryType, BigDecimal> ofMonth = totals.getOrDefault(month, Map.of());
                return new MonthlyTotalResponse(
                    month,
                    ofMonth.getOrDefault(CategoryType.INCOME, BigDecimal.ZERO),
                    ofMonth.getOrDefault(CategoryType.EXPENSE, BigDecimal.ZERO));
            })
            .toList();
    }

    /** Largest total first; categories with the same total stay ordered by name. */
    private List<CategoryExpenseResponse> expensesByCategory(UUID userId, YearMonth month, LocalDate today) {
        Map<UUID, BigDecimal> totals = dashboardRepository
            .sumExpensesByCategory(userId, month.atDay(1), month.atEndOfMonth(), today).stream()
            .collect(Collectors.toMap(CategoryTotal::categoryId, CategoryTotal::total));

        return categoryService.list(userId).stream()
            .filter(category -> totals.containsKey(category.id()))
            .map(category -> new CategoryExpenseResponse(
                category.id(), category.name(), category.color(), totals.get(category.id())))
            .sorted(Comparator.comparing(CategoryExpenseResponse::total).reversed())
            .toList();
    }
}
