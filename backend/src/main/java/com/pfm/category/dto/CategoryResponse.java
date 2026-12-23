package com.pfm.category.dto;

import com.pfm.category.CategoryType;

import java.util.UUID;

public record CategoryResponse(
    UUID id,
    String name,
    CategoryType type,
    String color,
    String icon,
    boolean isDefault,
    boolean active
) {
}
