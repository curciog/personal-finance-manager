package com.pfm.transaction;

import com.pfm.category.CategoryType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

final class TransactionSpecifications {

    private TransactionSpecifications() {
    }

    /**
     * The owner is always filtered. Every other argument is ignored when null, and both dates are
     * inclusive.
     */
    static Specification<Transaction> ownedBy(UUID userId, LocalDate from, LocalDate to,
                                              UUID accountId, UUID categoryId, CategoryType type) {
        Objects.requireNonNull(userId, "userId");

        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(builder.equal(root.get("userId"), userId));
            if (from != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.get("transactionDate"), from));
            }
            if (to != null) {
                predicates.add(builder.lessThanOrEqualTo(root.get("transactionDate"), to));
            }
            if (accountId != null) {
                predicates.add(builder.equal(root.get("accountId"), accountId));
            }
            if (categoryId != null) {
                predicates.add(builder.equal(root.get("categoryId"), categoryId));
            }
            if (type != null) {
                predicates.add(builder.equal(root.get("type"), type));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
