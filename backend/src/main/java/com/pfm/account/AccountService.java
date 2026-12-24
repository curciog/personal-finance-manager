package com.pfm.account;

import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.AccountStatus;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.account.dto.UpdateAccountRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AccountService {

    private final AccountRepository accountRepository;
    private final AccountMovements accountMovements;
    private final Clock clock;

    public AccountService(AccountRepository accountRepository, AccountMovements accountMovements,
                          Clock clock) {
        this.accountRepository = accountRepository;
        this.accountMovements = accountMovements;
        this.clock = clock;
    }

    @Transactional
    public AccountResponse create(UUID userId, CreateAccountRequest request) {
        Account account = accountRepository.save(new Account(
            userId,
            request.name().trim(),
            blankToNull(request.description()),
            request.type(),
            request.initialBalance()));

        return toResponse(account, BigDecimal.ZERO);
    }

    // Every method that returns a balance uses repeatable read: it combines two queries, which must
    // see the same committed state
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<AccountResponse> list(UUID userId) {
        Map<UUID, BigDecimal> totals = totalsUntilToday(userId);
        return accountRepository.findAllByUserIdOrderByName(userId).stream()
            .map(account -> toResponse(account, totals.getOrDefault(account.getId(), BigDecimal.ZERO)))
            .toList();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AccountResponse get(UUID userId, UUID id) {
        return toCurrentResponse(findOwned(userId, id));
    }

    /**
     * For callers that are about to use the account: same ownership check as {@link #get}, without
     * the balance. The account cannot be deactivated until the caller's transaction ends, and a
     * deactivation already running is waited for.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public AccountStatus lockStatus(UUID userId, UUID id) {
        Account account = accountRepository.findLockedByIdAndUserId(id, userId)
            .orElseThrow(AccountService::notFound);
        return new AccountStatus(account.getId(), account.isActive());
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public AccountResponse update(UUID userId, UUID id, UpdateAccountRequest request) {
        Account account = findOwned(userId, id);
        account.update(
            request.name().trim(),
            blankToNull(request.description()),
            request.type(),
            request.initialBalance());

        return toCurrentResponse(account);
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public AccountResponse deactivate(UUID userId, UUID id) {
        Account account = findOwned(userId, id);
        account.deactivate();

        return toCurrentResponse(account);
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public AccountResponse activate(UUID userId, UUID id) {
        Account account = findOwned(userId, id);
        account.activate();

        return toCurrentResponse(account);
    }

    private Account findOwned(UUID userId, UUID id) {
        return accountRepository.findByIdAndUserId(id, userId)
            .orElseThrow(AccountService::notFound);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found");
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private AccountResponse toCurrentResponse(Account account) {
        BigDecimal total = accountMovements.totalForAccount(
            account.getUserId(), account.getId(), LocalDate.now(clock));
        return toResponse(account, total);
    }

    // Transactions dated in the future only count when their day arrives
    private Map<UUID, BigDecimal> totalsUntilToday(UUID userId) {
        return accountMovements.totalsByAccount(userId, LocalDate.now(clock));
    }

    private static AccountResponse toResponse(Account account, BigDecimal total) {
        return new AccountResponse(
            account.getId(),
            account.getName(),
            account.getDescription(),
            account.getType(),
            account.getInitialBalance(),
            account.getInitialBalance().add(total),
            account.isActive());
    }
}
