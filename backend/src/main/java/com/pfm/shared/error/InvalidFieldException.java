package com.pfm.shared.error;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * A 400 for a rule that is only checked after the request was validated, answered like the
 * validation errors: with the field in {@code errors}.
 */
public class InvalidFieldException extends ResponseStatusException {

    public InvalidFieldException(String field, String message) {
        super(HttpStatus.BAD_REQUEST, "Invalid request content.");
        getBody().setProperty(
            "errors", List.of(new GlobalExceptionHandler.FieldViolation(field, message)));
    }
}
