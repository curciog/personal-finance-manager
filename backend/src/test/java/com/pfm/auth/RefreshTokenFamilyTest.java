package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import com.pfm.user.User;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class RefreshTokenFamilyTest {

    @Autowired
    private RefreshTokenService service;

    @Autowired
    private UserRepository userRepository;

    private UUID userId;

    @BeforeEach
    void createUser() {
        userRepository.deleteAll();
        userId = userRepository.save(new User("Ana", "ana@example.com", "unused")).getId();
    }

    @Test
    void keepsTheFamilyAtEachRotation() {
        RefreshTokenService.IssuedToken created = service.create(userId);

        RefreshTokenService.Rotation first = service.rotate(created.token());
        RefreshTokenService.Rotation second = service.rotate(first.token());

        assertEquals(created.familyId(), first.familyId());
        assertEquals(created.familyId(), second.familyId());
    }

    @Test
    void startsAnotherFamilyAtEachCreation() {
        assertNotEquals(service.create(userId).familyId(), service.create(userId).familyId());
    }
}
