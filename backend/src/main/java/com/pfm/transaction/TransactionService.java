package com.pfm.transaction;

import com.pfm.account.AccountService;
import com.pfm.account.dto.AccountResponse;
import com.pfm.category.CategoryService;
import com.pfm.category.dto.CategoryResponse;
import com.pfm.transaction.dto.CreateTransactionRequest;
import com.pfm.transaction.dto.TransactionResponse;
import com.pfm.transaction.dto.UpdateTransactionRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Service
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final AccountService accountService;
    private final CategoryService categoryService;

    public TransactionService(TransactionRepository transactionRepository,
                              AccountService accountService,
                              CategoryService categoryService) {
        this.transactionRepository = transactionRepository;
        this.accountService = accountService;
        this.categoryService = categoryService;
    }

    @Transactional
    public TransactionResponse create(UUID userId, CreateTransactionRequest request) {
        // Both lookups answer 404 for what belongs to someone else
        AccountResponse account = accountService.get(userId, request.accountId());
        CategoryResponse category = categoryService.get(userId, request.categoryId());
        if (!account.active()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account is inactive");
        }
        if (!category.active()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category is inactive");
        }

        Transaction transaction = transactionRepository.save(new Transaction(
            userId,
            account.id(),
            category.id(),
            category.type(),
            request.description().trim(),
            request.amount(),
            request.transactionDate(),
            blankToNull(request.notes())));

        return toResponse(transaction);
    }

    @Transactional(readOnly = true)
    public TransactionResponse get(UUID userId, UUID id) {
        return toResponse(findOwned(userId, id));
    }

    @Transactional
    public TransactionResponse update(UUID userId, UUID id, UpdateTransactionRequest request) {
        Transaction transaction = findOwned(userId, id);
        AccountResponse account = accountService.get(userId, request.accountId());
        CategoryResponse category = categoryService.get(userId, request.categoryId());
        // An old transaction can still be corrected after its account or category is deactivated
        if (!account.active() && !account.id().equals(transaction.getAccountId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account is inactive");
        }
        if (!category.active() && !category.id().equals(transaction.getCategoryId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category is inactive");
        }

        transaction.update(
            account.id(),
            category.id(),
            category.type(),
            request.description().trim(),
            request.amount(),
            request.transactionDate(),
            blankToNull(request.notes()));

        return toResponse(transaction);
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        transactionRepository.delete(findOwned(userId, id));
    }

    private Transaction findOwned(UUID userId, UUID id) {
        return transactionRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found"));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static TransactionResponse toResponse(Transaction transaction) {
        return new TransactionResponse(
            transaction.getId(),
            transaction.getAccountId(),
            transaction.getCategoryId(),
            transaction.getType(),
            transaction.getDescription(),
            transaction.getAmount(),
            transaction.getTransactionDate(),
            transaction.getNotes());
    }
}
