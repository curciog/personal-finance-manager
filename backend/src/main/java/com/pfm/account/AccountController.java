package com.pfm.account;

import com.pfm.account.dto.AccountResponse;
import com.pfm.account.dto.CreateAccountRequest;
import com.pfm.account.dto.UpdateAccountRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountResponse create(@AuthenticationPrincipal Jwt jwt,
                                  @Valid @RequestBody CreateAccountRequest request) {
        return accountService.create(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping
    public List<AccountResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return accountService.list(UUID.fromString(jwt.getSubject()));
    }

    @GetMapping("/{id}")
    public AccountResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return accountService.get(UUID.fromString(jwt.getSubject()), id);
    }

    @PutMapping("/{id}")
    public AccountResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                  @Valid @RequestBody UpdateAccountRequest request) {
        return accountService.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @PatchMapping("/{id}/deactivate")
    public AccountResponse deactivate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return accountService.deactivate(UUID.fromString(jwt.getSubject()), id);
    }

    @PatchMapping("/{id}/activate")
    public AccountResponse activate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return accountService.activate(UUID.fromString(jwt.getSubject()), id);
    }
}
