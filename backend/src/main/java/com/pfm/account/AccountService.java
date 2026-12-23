package com.pfm.account;

import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.CreateAccountRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
