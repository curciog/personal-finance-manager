package com.pfm.auth.dto;

import com.pfm.auth.ObviousPasswords;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// On the whole request because the password is also compared with the email
@Constraint(validatedBy = NotObviousPassword.Validator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface NotObviousPassword {

    String message() default "is too easy to guess";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<NotObviousPassword, RegisterRequest> {

        @Override
        public boolean isValid(RegisterRequest request, ConstraintValidatorContext context) {
            String password = request.password();
            // A missing password is for @NotBlank to report
            if (password == null || !ObviousPasswords.contains(password, request.email())) {
                return true;
            }
            // Reported on the password field, not on the request
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                .addPropertyNode("password")
                .addConstraintViolation();
            return false;
        }
    }
}
