package com.pfm.category;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.category.dto.UpdateCategoryRequest;
import com.pfm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CategoryTest {

    private static final List<String> DEFAULTS = List.of(
        "EXPENSE Alimentação", "EXPENSE Compras", "EXPENSE Contas da casa", "EXPENSE Educação",
        "EXPENSE Lazer", "EXPENSE Moradia", "EXPENSE Outros", "EXPENSE Saúde", "EXPENSE Transporte",
        "INCOME Freelance", "INCOME Investimentos", "INCOME Outras receitas", "INCOME Salário");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private DataSource dataSource;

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

    @Test
    void createsAndUpdatesCategory() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAndGetId(token, "Pets", "EXPENSE");

        send(put("/api/v1/categories/{id}", id), token, """
            {"name": "Animals", "color": "#222222", "icon": "cruelty_free"}
            """)
            .andExpect(status().isOk());

        send(get("/api/v1/categories/{id}", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Animals"))
            .andExpect(jsonPath("$.color").value("#222222"))
            .andExpect(jsonPath("$.icon").value("cruelty_free"))
            .andExpect(jsonPath("$.isDefault").value(false));
    }

    @Test
    void deactivatesAndReactivatesCategory() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAndGetId(token, "Pets", "EXPENSE");

        send(patch("/api/v1/categories/{id}/deactivate", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));
        send(get("/api/v1/categories/{id}", id), token)
            .andExpect(jsonPath("$.active").value(false));

        send(patch("/api/v1/categories/{id}/activate", id), token)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));
        send(get("/api/v1/categories/{id}", id), token)
            .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void rejectsRepeatedNameOfTheSameTypeIgnoringCase() throws Exception {
        String token = registerAndLogin("ana@example.com");
        createAndGetId(token, "Pets", "EXPENSE");
        String other = createAndGetId(token, "Gifts", "EXPENSE");

        create(token, "PETS", "EXPENSE").andExpect(status().isConflict());

        send(put("/api/v1/categories/{id}", other), token, """
            {"name": "pets", "color": "#111111", "icon": "pets"}
            """)
            .andExpect(status().isConflict());
        send(get("/api/v1/categories/{id}", other), token)
            .andExpect(jsonPath("$.name").value("Gifts"));
    }

    @Test
    void acceptsTheSameNameInTheOtherType() throws Exception {
        String token = registerAndLogin("ana@example.com");
        createAndGetId(token, "Pets", "EXPENSE");

        create(token, "Pets", "INCOME")
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.type").value("INCOME"));
    }

    @Test
    void updateDoesNotChangeTheType() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAndGetId(token, "Pets", "EXPENSE");

        send(put("/api/v1/categories/{id}", id), token, """
            {"name": "Pets", "type": "INCOME", "color": "#111111", "icon": "pets"}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.type").value("EXPENSE"));
        send(get("/api/v1/categories/{id}", id), token)
            .andExpect(jsonPath("$.type").value("EXPENSE"));
    }

    @Test
    void rejectsInvalidColor() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAndGetId(token, "Pets", "EXPENSE");

        send(post("/api/v1/categories"), token, """
            {"name": "Gifts", "type": "EXPENSE", "color": "red", "icon": "redeem"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("color"));
        send(put("/api/v1/categories/{id}", id), token, """
            {"name": "Pets", "color": "#F80", "icon": "pets"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("color"));
    }

    @Test
    void rejectsRequestsWithoutToken() throws Exception {
        String id = createAndGetId(registerAndLogin("ana@example.com"), "Pets", "EXPENSE");

        for (MockHttpServletRequestBuilder request : List.of(
            get("/api/v1/categories"),
            get("/api/v1/categories/{id}", id),
            post("/api/v1/categories"),
            put("/api/v1/categories/{id}", id),
            patch("/api/v1/categories/{id}/deactivate", id),
            patch("/api/v1/categories/{id}/activate", id))) {
            mockMvc.perform(request).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void anotherUserGetsNotFoundAndChangesNothing() throws Exception {
        String ana = registerAndLogin("ana@example.com");
        String bia = registerAndLogin("bia@example.com");
        String id = createAndGetId(ana, "Pets", "EXPENSE");

        send(get("/api/v1/categories/{id}", id), bia)
            .andExpect(status().isNotFound());
        send(put("/api/v1/categories/{id}", id), bia, """
            {"name": "Stolen", "color": "#000000", "icon": "lock"}
            """)
            .andExpect(status().isNotFound());
        send(patch("/api/v1/categories/{id}/deactivate", id), bia)
            .andExpect(status().isNotFound());

        send(get("/api/v1/categories/{id}", id), ana)
            .andExpect(jsonPath("$.name").value("Pets"))
            .andExpect(jsonPath("$.active").value(true));

        // activate only proves something on an inactive category
        send(patch("/api/v1/categories/{id}/deactivate", id), ana)
            .andExpect(status().isOk());
        send(patch("/api/v1/categories/{id}/activate", id), bia)
            .andExpect(status().isNotFound());
        send(get("/api/v1/categories/{id}", id), ana)
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void overlappingEditsDoNotOverwriteEachOther() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String id = createAndGetId(token, "Pets", "EXPENSE");
        UUID userId = userRepository.findByEmail("ana@example.com").orElseThrow().getId();

        // The first edit stays uncommitted while the second one reads the old row and tries to save
        CompletableFuture<Integer> secondStatus = new TransactionTemplate(transactionManager).execute(tx -> {
            categoryService.update(userId, UUID.fromString(id),
                new UpdateCategoryRequest("First", "#222222", "pets"));
            categoryService.list(userId); // the query flushes the update, which locks the row

            int firstEditPid = backendPid();
            CompletableFuture<Integer> second = CompletableFuture.supplyAsync(() -> rename(token, id, "Second"));
            awaitBlockedBy(firstEditPid, second);
            return second;
        });

        assertEquals(409, secondStatus.get(10, TimeUnit.SECONDS));
        send(get("/api/v1/categories/{id}", id), token)
            .andExpect(jsonPath("$.name").value("First"));
    }

    private int rename(String token, String id, String name) {
        try {
            return send(put("/api/v1/categories/{id}", id), token, """
                {"name": "%s", "color": "#333333", "icon": "pets"}
                """.formatted(name))
                .andReturn().getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void waitForBlockedEditIgnoresOtherLockWaits() throws Exception {
        try (Connection holder = dataSource.getConnection();
             Connection waiter = dataSource.getConnection();
             Statement hold = holder.createStatement();
             Statement wait = waiter.createStatement()) {
            holder.setAutoCommit(false);
            hold.execute("select pg_advisory_xact_lock(42)");
            ResultSet pid = hold.executeQuery("select pg_backend_pid()");
            pid.next();
            int holderPid = pid.getInt(1);
            CompletableFuture<Void> unrelated = CompletableFuture.runAsync(() -> {
                try {
                    wait.execute("select pg_advisory_xact_lock(42)");
                } catch (SQLException e) {
                    throw new IllegalStateException(e);
                }
            });
            try {
                int blockerPid = backendPid();
                // someone else is now stuck behind the advisory lock
                awaitBlockedBy(holderPid, unrelated);

                CompletableFuture<Void> request =
                    CompletableFuture.runAsync(() -> { }, CompletableFuture.delayedExecutor(1, TimeUnit.SECONDS));
                assertThrows(AssertionError.class, () -> awaitBlockedBy(blockerPid, request));
            } finally {
                holder.rollback();
                unrelated.get(10, TimeUnit.SECONDS);
            }
        }
    }

    private int backendPid() {
        return jdbcTemplate.queryForObject("select pg_backend_pid()", Integer.class);
    }

    private void awaitBlockedBy(int blockerPid, CompletableFuture<?> request) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < deadline && !request.isDone()) {
            jdbcTemplate.execute("select pg_stat_clear_snapshot()");
            if (jdbcTemplate.queryForObject(
                "select count(*) from pg_stat_activity where ? = any(pg_blocking_pids(pid))",
                Integer.class, blockerPid) > 0) {
                return;
            }
            Thread.onSpinWait();
        }
        throw new AssertionError("The second edit never waited for the first one");
    }

    @Test
    void databaseRefusesBlankName() throws Exception {
        register("ana@example.com").andExpect(status().isCreated());
        UUID userId = userRepository.findByEmail("ana@example.com").orElseThrow().getId();

        // Saved straight through the repository, so the request validation does not hide the database rule
        for (String name : List.of("", "   ", "\t\n")) {
            assertThrows(DataIntegrityViolationException.class, () -> categoryRepository.save(
                new Category(userId, name, CategoryType.EXPENSE, "#111111", "pets", false)));
        }
    }

    private String registerAndLogin(String email) throws Exception {
        register(email).andExpect(status().isCreated());

        String response = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.accessToken");
    }

    private ResultActions create(String token, String name, String type) throws Exception {
        return send(post("/api/v1/categories"), token, """
            {"name": "%s", "type": "%s", "color": "#111111", "icon": "pets"}
            """.formatted(name, type));
    }

    private String createAndGetId(String token, String name, String type) throws Exception {
        String response = create(token, name, type)
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token, String body)
        throws Exception {
        return send(request.contentType(MediaType.APPLICATION_JSON).content(body), token);
    }

    private ResultActions register(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "Test user", "email": "%s", "password": "Test-passphrase-42"}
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
