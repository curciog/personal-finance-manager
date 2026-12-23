package com.pfm.category;

import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CategoryTest {

    private static final List<String> DEFAULTS = List.of(
        "EXPENSE Bills", "EXPENSE Education", "EXPENSE Food", "EXPENSE Health", "EXPENSE Housing",
        "EXPENSE Leisure", "EXPENSE Other", "EXPENSE Shopping", "EXPENSE Transport",
        "INCOME Freelance", "INCOME Investments", "INCOME Other", "INCOME Salary");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
    }

    @Test
    void registrationCreatesTheDefaultCategories() throws Exception {
        register("ana@example.com").andExpect(status().isCreated());

        List<Category> categories = categoriesOf("ana@example.com");

        assertEquals(DEFAULTS, typesAndNames(categories));
        assertTrue(categories.stream().allMatch(Category::isDefaultCategory));
        assertTrue(categories.stream().allMatch(Category::isActive));
    }

    @Test
    void eachUserGetsTheirOwnCategories() throws Exception {
        register("ana@example.com").andExpect(status().isCreated());
        register("bia@example.com").andExpect(status().isCreated());

        List<Category> ana = categoriesOf("ana@example.com");
        List<Category> bia = categoriesOf("bia@example.com");

        assertEquals(DEFAULTS, typesAndNames(ana));
        assertEquals(DEFAULTS, typesAndNames(bia));
        List<UUID> anaIds = ana.stream().map(Category::getId).toList();
        assertTrue(bia.stream().noneMatch(category -> anaIds.contains(category.getId())));
    }

    @Test
    void repeatedRegistrationCreatesNothing() throws Exception {
        register("ana@example.com").andExpect(status().isCreated());

        register("ANA@example.com").andExpect(status().isConflict());

        assertEquals(1, userRepository.count());
        assertEquals(DEFAULTS.size(),
            jdbcTemplate.queryForObject("select count(*) from category", Integer.class));
    }

    private ResultActions register(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "Test user", "email": "%s", "password": "Password123"}
                """.formatted(email)));
    }

    private List<Category> categoriesOf(String email) {
        UUID userId = userRepository.findByEmail(email).orElseThrow().getId();
        return categoryRepository.findAllByUserIdOrderByName(userId);
    }

    private static List<String> typesAndNames(List<Category> categories) {
        return categories.stream()
            .map(category -> category.getType() + " " + category.getName())
            .sorted()
            .toList();
    }
}
