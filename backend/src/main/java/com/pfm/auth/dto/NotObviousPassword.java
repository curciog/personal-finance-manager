package com.pfm.auth.dto;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

// On the whole request because the password is also compared with the email
@Constraint(validatedBy = NotObviousPassword.Validator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface NotObviousPassword {

    String message() default "is too easy to guess";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<NotObviousPassword, RegisterRequest> {

        private static final Set<String> COMMON_PASSWORDS = load("/security/common-passwords.txt");

        @Override
        public boolean isValid(RegisterRequest request, ConstraintValidatorContext context) {
            String password = request.password();
            // A missing password is for @NotBlank to report
            if (password == null || !isObvious(password.toLowerCase(Locale.ROOT), request.email())) {
                return true;
            }
            // Reported on the password field, not on the request
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                .addPropertyNode("password")
                .addConstraintViolation();
            return false;
        }

        private static boolean isObvious(String password, String email) {
            return COMMON_PASSWORDS.contains(password)
                || email != null && password.equals(email.toLowerCase(Locale.ROOT));
        }

        private static Set<String> load(String resource) {
            InputStream stream = Objects.requireNonNull(
                NotObviousPassword.class.getResourceAsStream(resource), resource);
            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                return reader.lines()
                    .filter(line -> !line.startsWith("#"))
                    .collect(Collectors.toUnmodifiableSet());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
    }
}
