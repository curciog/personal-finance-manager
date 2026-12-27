package com.pfm.category;

import com.pfm.category.dto.CategoryResponse;
import com.pfm.category.dto.CategoryStatus;
import com.pfm.category.dto.CreateCategoryRequest;
import com.pfm.category.dto.UpdateCategoryRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static com.pfm.category.CategoryType.EXPENSE;
import static com.pfm.category.CategoryType.INCOME;

@Service
public class CategoryService {

    private static final List<DefaultCategory> DEFAULTS = List.of(
        new DefaultCategory("Alimentação", EXPENSE, "#EF6C00", "restaurant"),
        new DefaultCategory("Transporte", EXPENSE, "#1E88E5", "directions_bus"),
        new DefaultCategory("Moradia", EXPENSE, "#6D4C41", "home"),
        new DefaultCategory("Saúde", EXPENSE, "#E53935", "medical_services"),
        new DefaultCategory("Educação", EXPENSE, "#3949AB", "school"),
        new DefaultCategory("Lazer", EXPENSE, "#8E24AA", "sports_esports"),
        new DefaultCategory("Compras", EXPENSE, "#D81B60", "shopping_bag"),
        new DefaultCategory("Contas da casa", EXPENSE, "#F9A825", "receipt_long"),
        new DefaultCategory("Outros", EXPENSE, "#757575", "more_horiz"),
        new DefaultCategory("Salário", INCOME, "#43A047", "payments"),
        new DefaultCategory("Freelance", INCOME, "#00897B", "work"),
        new DefaultCategory("Investimentos", INCOME, "#00ACC1", "trending_up"),
        new DefaultCategory("Outras receitas", INCOME, "#546E7A", "more_horiz"));

    private final CategoryRepository categoryRepository;

    public CategoryService(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Transactional
    public void createDefaults(UUID userId) {
        DEFAULTS.forEach(category -> categoryRepository.save(new Category(
            userId,
            category.name(),
            category.type(),
            category.color(),
            category.icon(),
            true)));
    }

    @Transactional
    public CategoryResponse create(UUID userId, CreateCategoryRequest request) {
        Category category = categoryRepository.save(new Category(
            userId,
            request.name().trim(),
            request.type(),
            request.color(),
            request.icon(),
            false));

        return toResponse(category);
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> list(UUID userId) {
        return categoryRepository.findAllByUserIdOrderByName(userId).stream()
            .map(CategoryService::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public CategoryResponse get(UUID userId, UUID id) {
        return toResponse(findOwned(userId, id));
    }

    /**
     * For callers that are about to use the category. It cannot be deactivated until the caller's
     * transaction ends, and a deactivation already running is waited for.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public CategoryStatus lockStatus(UUID userId, UUID id) {
        Category category = categoryRepository.findLockedByIdAndUserId(id, userId)
            .orElseThrow(CategoryService::notFound);
        return new CategoryStatus(category.getId(), category.getType(), category.isActive());
    }

    @Transactional
    public CategoryResponse update(UUID userId, UUID id, UpdateCategoryRequest request) {
        Category category = findOwned(userId, id);
        category.update(request.name().trim(), request.color(), request.icon());

        return toResponse(category);
    }

    @Transactional
    public CategoryResponse deactivate(UUID userId, UUID id) {
        Category category = findOwned(userId, id);
        category.deactivate();

        return toResponse(category);
    }

    @Transactional
    public CategoryResponse activate(UUID userId, UUID id) {
        Category category = findOwned(userId, id);
        category.activate();

        return toResponse(category);
    }

    private Category findOwned(UUID userId, UUID id) {
        return categoryRepository.findByIdAndUserId(id, userId)
            .orElseThrow(CategoryService::notFound);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found");
    }

    private static CategoryResponse toResponse(Category category) {
        return new CategoryResponse(
            category.getId(),
            category.getName(),
            category.getType(),
            category.getColor(),
            category.getIcon(),
            category.isDefaultCategory(),
            category.isActive());
    }

    private record DefaultCategory(String name, CategoryType type, String color, String icon) {
    }
}
