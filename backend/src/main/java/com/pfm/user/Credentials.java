package com.pfm.user;

import java.util.UUID;

/**
 * What a password is checked against. It is read apart from the {@link User}, so that loading the
 * user afterwards reads the row again instead of returning what is already in memory.
 */
public record Credentials(UUID id, String passwordHash) {
}
