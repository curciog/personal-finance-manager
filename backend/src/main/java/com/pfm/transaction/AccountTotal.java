package com.pfm.transaction;

import java.math.BigDecimal;
import java.util.UUID;

record AccountTotal(UUID accountId, BigDecimal total) {
}
