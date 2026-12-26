package com.pfm.dashboard;

import com.pfm.category.CategoryType;

import java.math.BigDecimal;

record MonthTypeTotal(int year, int month, CategoryType type, BigDecimal total) {
}
