package com.pfm.dashboard;

import com.pfm.dashboard.dto.CategoryExpenseResponse;
import com.pfm.transaction.Transaction;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Read only: it sums in the database, so the transactions of a period are never loaded. Both queries
 * take the period, with both dates included, and today, because a transaction dated in the future
 * only counts when its day arrives, as in the account balance.
 */
@Transactional(readOnly = true)
public interface DashboardRepository extends Repository<Transaction, UUID> {

    /** A month or type with nothing to sum has no entry. */
    @Query("""
        select new com.pfm.dashboard.MonthTypeTotal(
            year(t.transactionDate), month(t.transactionDate), t.type, sum(t.amount))
        from Transaction t
        where t.userId = :userId
            and t.transactionDate between :from and :to
            and t.transactionDate <= :today
        group by year(t.transactionDate), month(t.transactionDate), t.type
        """)
    List<MonthTypeTotal> sumByMonthAndType(@Param("userId") UUID userId, @Param("from") LocalDate from,
                                           @Param("to") LocalDate to, @Param("today") LocalDate today);

    /** Largest total first. Inactive categories are included: the money was spent. */
    @Query("""
        select new com.pfm.dashboard.dto.CategoryExpenseResponse(c.id, c.name, c.color, sum(t.amount))
        from Transaction t
        join Category c on c.id = t.categoryId and c.userId = t.userId
        where t.userId = :userId
            and t.type = com.pfm.category.CategoryType.EXPENSE
            and t.transactionDate between :from and :to
            and t.transactionDate <= :today
        group by c.id, c.name, c.color
        order by sum(t.amount) desc, c.name
        """)
    List<CategoryExpenseResponse> sumExpensesByCategory(@Param("userId") UUID userId,
                                                        @Param("from") LocalDate from,
                                                        @Param("to") LocalDate to,
                                                        @Param("today") LocalDate today);
}
