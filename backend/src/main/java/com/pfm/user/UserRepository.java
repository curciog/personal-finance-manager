package com.pfm.user;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {

    boolean existsByEmail(String email);

    Optional<User> findByEmail(String email);

    // The locks below last until the transaction ends. Whoever starts a session reads the user with
    // a shared lock, and a password change with an exclusive one: the change waits for the sessions
    // being started, so that it can end them, and later ones wait to see the new password

    @Lock(LockModeType.PESSIMISTIC_READ)
    Optional<User> findSharedById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_READ)
    Optional<User> findSharedByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findForUpdateById(UUID id);
}
