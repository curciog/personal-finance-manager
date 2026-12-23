package com.pfm.account;

import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.account.dto.UpdateAccountRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
public class AccountService {

    private final AccountRepository accountRepository;

    public AccountService(AccountRepository accountRepository) {
        this.accountRepository = accountRepository;
    }

    @Transactional
    public AccountResponse create(UUID userId, CreateAccountRequest request) {
        Account account = accountRepository.save(new Account(
            userId,
            request.name().trim(),
            blankToNull(request.description()),
            request.type(),
            request.initialBalance()));

        return toResponse(account);
    }

    @Transactional(readOnly = true)
    public List<AccountResponse> list(UUID userId) {
        return accountRepository.findAllByUserIdOrderByName(userId).stream()
            .map(AccountService::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public AccountResponse get(UUID userId, UUID id) {
        return toResponse(findOwned(userId, id));
    }

    @Transactional
    public AccountResponse update(UUID userId, UUID id, UpdateAccountRequest request) {
        Account account = findOwned(userId, id);
        account.update(
            request.name().trim(),
            blankToNull(request.description()),
            request.type(),
            request.initialBalance());

        return toResponse(account);
    }

    @Transactional
    public AccountResponse deactivate(UUID userId, UUID id) {
        Account account = findOwned(userId, id);
        account.deactivate();

        return toResponse(account);
    }

    @Transactional
    public AccountResponse activate(UUID userId, UUID id) {
        Account account = findOwned(userId, id);
        account.activate();

        return toResponse(account);
    }

    private Account findOwned(UUID userId, UUID id) {
        return accountRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found"));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static AccountResponse toResponse(Account account) {
        return new AccountResponse(
            account.getId(),
            account.getName(),
            account.getDescription(),
            account.getType(),
            account.getInitialBalance(),
            account.isActive());
    }
}
