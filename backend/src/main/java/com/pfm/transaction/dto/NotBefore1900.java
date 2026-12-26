package com.pfm.transaction.dto;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.LocalDate;

// A year typed as "26" arrives as 0026: the transaction would be outside every month the dashboard
// shows and still change the balance
@Constraint(validatedBy = NotBefore1900.Validator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface NotBefore1900 {

    String message() default "must not be before 1900-01-01";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<NotBefore1900, LocalDate> {

        private static final LocalDate FIRST_DATE = LocalDate.of(1900, 1, 1);

        @Override
        public boolean isValid(LocalDate date, ConstraintValidatorContext context) {
            // A missing date is for @NotNull to report
            return date == null || !date.isBefore(FIRST_DATE);
        }
    }
}
