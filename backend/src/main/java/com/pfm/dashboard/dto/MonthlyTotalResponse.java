package com.pfm.dashboard.dto;

import java.math.BigDecimal;
import java.time.YearMonth;

public record MonthlyTotalResponse(
    YearMonth month,
    BigDecimal income,
    BigDecimal expense
) {
}
