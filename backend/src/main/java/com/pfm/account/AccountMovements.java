package com.pfm.account;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

/**
 * How much moved in each account. It lives here and is implemented by the transaction module, so
 * that accounts do not depend on transactions.
 */
public interface AccountMovements {

    /**
     * Income minus expenses of each account of the user, counting up to and including the given
     * date. The key is the account id; an account with nothing to count has no entry.
     */
    Map<UUID, BigDecimal> totalsByAccount(UUID userId, LocalDate until);

    /** The same total for a single account of the user; zero when there is nothing to count. */
    BigDecimal totalForAccount(UUID userId, UUID accountId, LocalDate until);
}
