package com.pfm.auth;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * The passwords too easy to guess: the common ones and the email of the account, in any case.
 */
public final class ObviousPasswords {

    private static final Set<String> COMMON = load("/security/common-passwords.txt");

    private ObviousPasswords() {
    }

    public static boolean contains(String password, String email) {
        String lowerCase = password.toLowerCase(Locale.ROOT);
        return COMMON.contains(lowerCase)
            || email != null && lowerCase.equals(email.toLowerCase(Locale.ROOT));
    }

    private static Set<String> load(String resource) {
        InputStream stream = Objects.requireNonNull(
            ObviousPasswords.class.getResourceAsStream(resource), resource);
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
