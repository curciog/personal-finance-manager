package com.pfm.shared.error;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.sql.SQLException;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final String SERIALIZATION_FAILURE = "40001";

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
        MethodArgumentNotValidException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request) {
        ProblemDetail problem = ex.getBody();
        problem.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
            .map(error -> new FieldViolation(error.getField(), error.getDefaultMessage()))
            .toList());
        return handleExceptionInternal(ex, problem, headers, status, request);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail handleDataIntegrity(DataIntegrityViolationException ex) {
        return ProblemDetail.forStatusAndDetail(
            HttpStatus.CONFLICT, "The request conflicts with existing data");
    }

    // A stale @Version
    @ExceptionHandler(OptimisticLockingFailureException.class)
    ProblemDetail handleStaleData(OptimisticLockingFailureException ex) {
        return changedByAnotherRequest();
    }

    // Under repeatable read a concurrent change is reported by the database as a serialization
    // failure, which arrives as a pessimistic locking exception. Deadlocks and lock timeouts arrive
    // as the same kind of exception, but they are server errors and are thrown on.
    @ExceptionHandler(PessimisticLockingFailureException.class)
    ProblemDetail handleLockFailure(PessimisticLockingFailureException ex) {
        // The state is looked for in the whole chain: nothing guarantees that the driver's
        // exception is the deepest one
        for (Throwable cause = ex.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && SERIALIZATION_FAILURE.equals(sql.getSQLState())) {
                return changedByAnotherRequest();
            }
        }
        throw ex;
    }

    private static ProblemDetail changedByAnotherRequest() {
        return ProblemDetail.forStatusAndDetail(
            HttpStatus.CONFLICT, "The data was changed by another request");
    }

    record FieldViolation(String field, String message) {
    }
}
