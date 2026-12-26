package com.pfm.dashboard;

import java.math.BigDecimal;
import java.util.UUID;

record CategoryTotal(UUID categoryId, BigDecimal total) {
}
