package com.pfm.dashboard.dto;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;

public record DashboardResponse(
    YearMonth month,
    BigDecimal totalBalance,
    BigDecimal income,
    BigDecimal expense,
    BigDecimal result,
    List<CategoryExpenseResponse> expensesByCategory,
    List<MonthlyTotalResponse> monthlyTotals
) {
}
