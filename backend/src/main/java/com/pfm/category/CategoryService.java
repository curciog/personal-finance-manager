package com.pfm.category;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static com.pfm.category.CategoryType.EXPENSE;
import static com.pfm.category.CategoryType.INCOME;

@Service
public class CategoryService {

    private static final List<DefaultCategory> DEFAULTS = List.of(
        new DefaultCategory("Food", EXPENSE, "#EF6C00", "restaurant"),
        new DefaultCategory("Transport", EXPENSE, "#1E88E5", "directions_bus"),
        new DefaultCategory("Housing", EXPENSE, "#6D4C41", "home"),
        new DefaultCategory("Health", EXPENSE, "#E53935", "medical_services"),
        new DefaultCategory("Education", EXPENSE, "#3949AB", "school"),
        new DefaultCategory("Leisure", EXPENSE, "#8E24AA", "sports_esports"),
        new DefaultCategory("Shopping", EXPENSE, "#D81B60", "shopping_bag"),
        new DefaultCategory("Bills", EXPENSE, "#F9A825", "receipt_long"),
        new DefaultCategory("Other", EXPENSE, "#757575", "more_horiz"),
        new DefaultCategory("Salary", INCOME, "#43A047", "payments"),
        new DefaultCategory("Freelance", INCOME, "#00897B", "work"),
        new DefaultCategory("Investments", INCOME, "#00ACC1", "trending_up"),
        new DefaultCategory("Other", INCOME, "#546E7A", "more_horiz"));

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

    private record DefaultCategory(String name, CategoryType type, String color, String icon) {
    }
}
