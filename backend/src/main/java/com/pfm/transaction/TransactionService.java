package com.pfm.transaction;

import com.pfm.account.AccountService;
import com.pfm.account.dto.AccountStatus;
import com.pfm.category.CategoryService;
import com.pfm.category.CategoryType;
import com.pfm.category.dto.CategoryStatus;
import com.pfm.transaction.dto.CreateTransactionRequest;
import com.pfm.transaction.dto.PageResponse;
import com.pfm.transaction.dto.TransactionResponse;
import com.pfm.transaction.dto.UpdateTransactionRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.UUID;

@Service
public class TransactionService {

    // The id breaks ties between transactions of the same day, so pages never overlap
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "transactionDate", "id");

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
        // Both answer 404 for what belongs to someone else, and hold the rows until the commit,
        // so neither can be deactivated between this check and the save
        AccountStatus account = accountService.lockStatus(userId, request.accountId());
        CategoryStatus category = categoryService.lockStatus(userId, request.categoryId());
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

    @Transactional(readOnly = true)
    public PageResponse<TransactionResponse> list(UUID userId, LocalDate from, LocalDate to, UUID accountId,
                                                  UUID categoryId, CategoryType type, int page, int size) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "from must not be after to");
        }

        Page<Transaction> result = transactionRepository.findAll(
            TransactionSpecifications.ownedBy(userId, from, to, accountId, categoryId, type),
            PageRequest.of(page, size, NEWEST_FIRST));

        return new PageResponse<>(
            result.getContent().stream().map(TransactionService::toResponse).toList(),
            result.getNumber(),
            result.getSize(),
            result.getTotalElements(),
            result.getTotalPages());
    }

    @Transactional
    public TransactionResponse update(UUID userId, UUID id, UpdateTransactionRequest request) {
        Transaction transaction = findOwned(userId, id);
        AccountStatus account = accountService.lockStatus(userId, request.accountId());
        CategoryStatus category = categoryService.lockStatus(userId, request.categoryId());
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
