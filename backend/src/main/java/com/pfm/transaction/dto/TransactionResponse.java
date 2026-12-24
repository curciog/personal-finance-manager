package com.pfm.transaction.dto;

import com.pfm.category.CategoryType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record TransactionResponse(
    UUID id,
    UUID accountId,
    UUID categoryId,
    CategoryType type,
    String description,
    BigDecimal amount,
    LocalDate transactionDate,
    String notes
) {
}
