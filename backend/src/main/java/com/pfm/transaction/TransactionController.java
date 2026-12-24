package com.pfm.transaction;

import com.pfm.category.CategoryType;
import com.pfm.transaction.dto.CreateTransactionRequest;
import com.pfm.transaction.dto.PageResponse;
import com.pfm.transaction.dto.TransactionResponse;
import com.pfm.transaction.dto.UpdateTransactionRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionController {

    private static final int MAX_SIZE = 100;
    // Above this, page * size no longer fits the int offset of the query
    private static final int MAX_PAGE = Integer.MAX_VALUE / MAX_SIZE;

    private final TransactionService transactionService;

    public TransactionController(TransactionService transactionService) {
        this.transactionService = transactionService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TransactionResponse create(@AuthenticationPrincipal Jwt jwt,
                                      @Valid @RequestBody CreateTransactionRequest request) {
        return transactionService.create(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping
    public PageResponse<TransactionResponse> list(
        @AuthenticationPrincipal Jwt jwt,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(required = false) UUID accountId,
        @RequestParam(required = false) UUID categoryId,
        @RequestParam(required = false) CategoryType type,
        @RequestParam(defaultValue = "0") @Min(0) @Max(MAX_PAGE) int page,
        @RequestParam(defaultValue = "20") @Min(1) @Max(MAX_SIZE) int size) {
        return transactionService.list(UUID.fromString(jwt.getSubject()),
            from, to, accountId, categoryId, type, page, size);
    }

    @GetMapping("/{id}")
    public TransactionResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return transactionService.get(UUID.fromString(jwt.getSubject()), id);
    }

    @PutMapping("/{id}")
    public TransactionResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                      @Valid @RequestBody UpdateTransactionRequest request) {
        return transactionService.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        transactionService.delete(UUID.fromString(jwt.getSubject()), id);
    }
}
