package com.pfm.account.dto;

import com.pfm.account.AccountType;

import java.math.BigDecimal;
import java.util.UUID;

public record AccountResponse(
    UUID id,
    String name,
    String description,
    AccountType type,
    BigDecimal initialBalance,
    BigDecimal currentBalance,
    boolean active
) {
}
