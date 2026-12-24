package com.pfm.category.dto;

import com.pfm.category.CategoryType;

import java.util.UUID;

/** What another module needs to know before using a category. */
public record CategoryStatus(UUID id, CategoryType type, boolean active) {
}
