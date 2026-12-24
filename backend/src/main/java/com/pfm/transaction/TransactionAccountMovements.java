package com.pfm.transaction;

import com.pfm.account.AccountMovements;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Uses only the repository: TransactionService depends on the account module already. */
@Component
class TransactionAccountMovements implements AccountMovements {

    private final TransactionRepository transactionRepository;

    TransactionAccountMovements(TransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, BigDecimal> totalsByAccount(UUID userId, LocalDate until) {
        return transactionRepository.sumByAccount(userId, until).stream()
            .collect(Collectors.toMap(AccountTotal::accountId, AccountTotal::total));
    }

    @Override
    @Transactional(readOnly = true)
    public BigDecimal totalForAccount(UUID userId, UUID accountId, LocalDate until) {
        BigDecimal total = transactionRepository.sumOfAccount(userId, accountId, until);
        return total == null ? BigDecimal.ZERO : total;
    }
}
