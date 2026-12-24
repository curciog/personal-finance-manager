package com.pfm.account.dto;

import java.util.UUID;

/** What another module needs to know before using an account, without computing its balance. */
public record AccountStatus(UUID id, boolean active) {
}
