package com.pfm.dashboard.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record CategoryExpenseResponse(
    UUID categoryId,
    String name,
    String color,
    BigDecimal total
) {
}
