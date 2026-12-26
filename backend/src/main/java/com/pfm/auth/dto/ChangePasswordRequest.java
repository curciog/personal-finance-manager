package com.pfm.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// The other rules of the new password need the account, so the service checks them
public record ChangePasswordRequest(
    @NotBlank @Size(max = 72) String currentPassword,
    @NotBlank @Size(min = 8, max = 72) String newPassword
) {
}
