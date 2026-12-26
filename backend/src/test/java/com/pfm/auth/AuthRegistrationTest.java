package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AuthRegistrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
    }

    @Test
    void registersUserAndStoresHashedPassword() throws Exception {
        register("Ana", "Ana@Example.com", "Test-passphrase-42")
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.email").value("ana@example.com"))
            .andExpect(jsonPath("$.passwordHash").doesNotExist());

        String hash = userRepository.findAll().getFirst().getPasswordHash();
        assertTrue(hash.startsWith("{bcrypt}"));
    }

    @Test
    void rejectsDuplicatedEmail() throws Exception {
        register("Ana", "ana@example.com", "Test-passphrase-42")
            .andExpect(status().isCreated());

        register("Other", "ANA@example.com", "Test-passphrase-42")
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("Email already registered"));
    }

    @Test
    void rejectsInvalidData() throws Exception {
        register("", "not-an-email", "123")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors").isNotEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"password", "PassWord123", "12345678"})
    void rejectsCommonPasswordIgnoringCase(String password) throws Exception {
        register("Ana", "ana@example.com", password)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("password"))
            .andExpect(jsonPath("$.errors[0].message").value("is too easy to guess"));

        assertEquals(0, userRepository.count());
    }

    @Test
    void rejectsPasswordEqualToTheEmailIgnoringCase() throws Exception {
        register("Ana", "Ana@Example.com", "aNa@example.COM")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("password"))
            .andExpect(jsonPath("$.errors[0].message").value("is too easy to guess"));

        assertEquals(0, userRepository.count());
    }

    private ResultActions register(String name, String email, String password) throws Exception {
        String body = """
                {"name": "%s", "email": "%s", "password": "%s"}
                """.formatted(name, email, password);

        return mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }
}
