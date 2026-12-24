package com.pfm.category;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Extends {@link Repository} instead of JpaRepository on purpose: findById and the delete
 * methods must not exist here. A category is only found together with its owner, and is
 * deactivated instead of deleted.
 */
public interface CategoryRepository extends Repository<Category, UUID> {

    Category save(Category category);

    List<Category> findAllByUserIdOrderByName(UUID userId);

    Optional<Category> findByIdAndUserId(UUID id, UUID userId);

    /** Also locks the row against changes until the current transaction ends. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    Optional<Category> findLockedByIdAndUserId(UUID id, UUID userId);
}
