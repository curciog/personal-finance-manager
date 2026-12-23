package com.pfm.category;

import com.pfm.category.dto.CategoryResponse;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.category.dto.UpdateCategoryRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse create(@AuthenticationPrincipal Jwt jwt,
                                  @Valid @RequestBody CreateCategoryRequest request) {
        return categoryService.create(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping
    public List<CategoryResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return categoryService.list(UUID.fromString(jwt.getSubject()));
    }

    @GetMapping("/{id}")
    public CategoryResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return categoryService.get(UUID.fromString(jwt.getSubject()), id);
    }

    @PutMapping("/{id}")
    public CategoryResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                  @Valid @RequestBody UpdateCategoryRequest request) {
        return categoryService.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @PatchMapping("/{id}/deactivate")
    public CategoryResponse deactivate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return categoryService.deactivate(UUID.fromString(jwt.getSubject()), id);
    }

    @PatchMapping("/{id}/activate")
    public CategoryResponse activate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return categoryService.activate(UUID.fromString(jwt.getSubject()), id);
    }
}
