package com.pfm.category.dto;

import com.pfm.category.CategoryType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCategoryRequest(
    @NotBlank @Size(max = 60) String name,
    @NotNull CategoryType type,
    @NotNull @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color,
    @NotNull @Size(max = 50) @Pattern(regexp = "[a-z0-9_]+") String icon
) {
}
