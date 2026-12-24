package com.pfm.transaction;

import org.springframework.data.repository.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Extends {@link Repository} instead of JpaRepository on purpose: a transaction is only found
 * together with its owner. Unlike accounts and categories it can really be deleted, and delete
 * takes the entity so that it has to be found by its owner first.
 */
public interface TransactionRepository extends Repository<Transaction, UUID> {

    Transaction save(Transaction transaction);

    Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

    void delete(Transaction transaction);
}
