package com.pfm.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UpdateTransactionRequest(
    @NotNull UUID accountId,
    @NotNull UUID categoryId,
    @NotBlank @Size(max = 150) String description,
    @NotNull @DecimalMin("0.01") @Digits(integer = 17, fraction = 2) BigDecimal amount,
    @NotNull @NotBefore1900 LocalDate transactionDate,
    @Size(max = 500) String notes
) {
}
