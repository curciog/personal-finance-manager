package com.pfm.transaction;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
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

    /** Build the specification with {@link TransactionSpecifications}, which filters by owner. */
    Page<Transaction> findAll(Specification<Transaction> specification, Pageable pageable);

    @Query("""
        select new com.pfm.transaction.AccountTotal(t.accountId,
            sum(case when t.type = com.pfm.category.CategoryType.INCOME then t.amount else -t.amount end))
        from Transaction t
        where t.userId = :userId and t.transactionDate <= :until
        group by t.accountId
        """)
    List<AccountTotal> sumByAccount(@Param("userId") UUID userId, @Param("until") LocalDate until);

    /** Null when the account has nothing to sum. */
    @Query("""
        select sum(case when t.type = com.pfm.category.CategoryType.INCOME then t.amount else -t.amount end)
        from Transaction t
        where t.userId = :userId and t.accountId = :accountId and t.transactionDate <= :until
        """)
    BigDecimal sumOfAccount(@Param("userId") UUID userId, @Param("accountId") UUID accountId,
                            @Param("until") LocalDate until);

    void delete(Transaction transaction);
}
