package com.pfm.transaction;

import com.jayway.jsonpath.JsonPath;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class TransactionApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
    }

    @Test
    void createsAndReadsBackWithTheTypeOfTheCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");

        for (String type : List.of("EXPENSE", "INCOME")) {
            String categoryId = type.equals("EXPENSE") ? ana.expenseId() : ana.incomeId();
            String response = create(ana.token(), ana.accountId(), categoryId, "12.50")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value(type))
                .andReturn().getResponse().getContentAsString();

            send(get("/api/v1/transactions/{id}", JsonPath.<String>read(response, "$.id")), ana.token())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountId").value(ana.accountId()))
                .andExpect(jsonPath("$.categoryId").value(categoryId))
                .andExpect(jsonPath("$.type").value(type))
                .andExpect(jsonPath("$.description").value("Lunch"))
                .andExpect(jsonPath("$.amount").value(12.5))
                .andExpect(jsonPath("$.transactionDate").value("2026-12-23"));
        }
    }

    @Test
    void rejectsRequestsWithoutToken() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);

        mockMvc.perform(get("/api/v1/transactions/{id}", id))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/transactions")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(ana.accountId(), ana.expenseId(), "1.00")))
            .andExpect(status().isUnauthorized());
        assertSaved(1);
    }

    @Test
    void anotherUsersAccountOrCategoryIsNotFound() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        Owner bia = registerOwner("bia@example.com");

        create(ana.token(), bia.accountId(), ana.expenseId(), "1.00")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Account not found"));
        create(ana.token(), ana.accountId(), bia.expenseId(), "1.00")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Category not found"));
        assertSaved(0);
    }

    @Test
    void anotherUserCannotReadTheTransaction() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        Owner bia = registerOwner("bia@example.com");
        String id = createAndGetId(ana);

        send(get("/api/v1/transactions/{id}", id), bia.token())
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Transaction not found"));
    }

    @Test
    void refusesInactiveAccount() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        send(patch("/api/v1/accounts/{id}/deactivate", ana.accountId()), ana.token())
            .andExpect(status().isOk());

        create(ana.token(), ana.accountId(), ana.expenseId(), "1.00")
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("Account is inactive"));
        assertSaved(0);
    }

    @Test
    void refusesInactiveCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        send(patch("/api/v1/categories/{id}/deactivate", ana.expenseId()), ana.token())
            .andExpect(status().isOk());

        create(ana.token(), ana.accountId(), ana.expenseId(), "1.00")
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("Category is inactive"));
        assertSaved(0);
    }

    @Test
    void rejectsZeroAndThreeDecimalAmounts() throws Exception {
        Owner ana = registerOwner("ana@example.com");

        for (String amount : List.of("0", "1.234")) {
            create(ana.token(), ana.accountId(), ana.expenseId(), amount)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("amount"));
        }
        assertSaved(0);
    }

    @Test
    void updatesEveryFieldAndTheTypeFollowsTheCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);
        String otherAccount = createAccount(ana.token());

        send(put("/api/v1/transactions/{id}", id)
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"accountId": "%s", "categoryId": "%s", "description": "Refund",
                 "amount": 99.90, "transactionDate": "2027-01-15", "notes": "Corrected"}
                """.formatted(otherAccount, ana.incomeId())), ana.token())
            .andExpect(status().isOk());

        send(get("/api/v1/transactions/{id}", id), ana.token())
            .andExpect(jsonPath("$.accountId").value(otherAccount))
            .andExpect(jsonPath("$.categoryId").value(ana.incomeId()))
            .andExpect(jsonPath("$.type").value("INCOME"))
            .andExpect(jsonPath("$.description").value("Refund"))
            .andExpect(jsonPath("$.amount").value(99.9))
            .andExpect(jsonPath("$.transactionDate").value("2027-01-15"))
            .andExpect(jsonPath("$.notes").value("Corrected"));
    }

    @Test
    void updatesATransactionThatKeepsItsInactiveAccountAndCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);
        deactivate("accounts", ana.accountId(), ana.token());
        deactivate("categories", ana.expenseId(), ana.token());

        update(ana.token(), id, ana.accountId(), ana.expenseId(), "2.00")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.amount").value(2.0));
    }

    @Test
    void refusesToMoveATransactionToAnInactiveAccountOrCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);
        String otherAccount = createAccount(ana.token());
        deactivate("accounts", otherAccount, ana.token());
        deactivate("categories", ana.incomeId(), ana.token());

        update(ana.token(), id, otherAccount, ana.expenseId(), "2.00")
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("Account is inactive"));
        update(ana.token(), id, ana.accountId(), ana.incomeId(), "2.00")
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.detail").value("Category is inactive"));
        assertUnchanged(ana, id);
    }

    @Test
    void cannotMoveATransactionToAnotherUsersAccountOrCategory() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        Owner bia = registerOwner("bia@example.com");
        String id = createAndGetId(ana);

        update(ana.token(), id, bia.accountId(), ana.expenseId(), "2.00")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Account not found"));
        update(ana.token(), id, ana.accountId(), bia.expenseId(), "2.00")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Category not found"));
        assertUnchanged(ana, id);
    }

    @Test
    void anotherUserCannotUpdateOrDeleteTheTransaction() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        Owner bia = registerOwner("bia@example.com");
        String id = createAndGetId(ana);

        // Bia sends her own account and category, so only the transaction itself can be refused
        update(bia.token(), id, bia.accountId(), bia.expenseId(), "2.00")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Transaction not found"));
        send(delete("/api/v1/transactions/{id}", id), bia.token())
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.detail").value("Transaction not found"));
        assertUnchanged(ana, id);
    }

    @Test
    void deletesTheTransaction() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);

        send(delete("/api/v1/transactions/{id}", id), ana.token())
            .andExpect(status().isNoContent());

        send(get("/api/v1/transactions/{id}", id), ana.token())
            .andExpect(status().isNotFound());
        assertSaved(0);
    }

    @Test
    void rejectsUpdateAndDeleteWithoutToken() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);

        mockMvc.perform(put("/api/v1/transactions/{id}", id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(ana.accountId(), ana.expenseId(), "2.00")))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/transactions/{id}", id))
            .andExpect(status().isUnauthorized());
        assertUnchanged(ana, id);
    }

    @Test
    void rejectsUpdateWithZeroAmount() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);

        update(ana.token(), id, ana.accountId(), ana.expenseId(), "0")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("amount"));
        assertUnchanged(ana, id);
    }

    @Test
    void refusesADateBefore1900WhenCreatingAndUpdating() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);

        // The year 26 is what typing only "26" in the year of a date field gives
        for (String date : List.of("0026-12-23", "1899-12-31")) {
            String body = body(ana.accountId(), ana.expenseId(), "2.00", date);
            for (MockHttpServletRequestBuilder request : List.of(
                post("/api/v1/transactions"), put("/api/v1/transactions/{id}", id))) {
                send(request.contentType(MediaType.APPLICATION_JSON).content(body), ana.token())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errors[0].field").value("transactionDate"))
                    .andExpect(jsonPath("$.errors[0].message").value("must not be before 1900-01-01"));
            }
        }

        assertSaved(1);
        assertUnchanged(ana, id);
        send(get("/api/v1/transactions/{id}", id), ana.token())
            .andExpect(jsonPath("$.transactionDate").value("2026-12-23"));
    }

    @Test
    void acceptsTheFirstDayOf1900WhenCreatingAndUpdating() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String id = createAndGetId(ana);
        String body = body(ana.accountId(), ana.expenseId(), "2.00", "1900-01-01");

        send(post("/api/v1/transactions").contentType(MediaType.APPLICATION_JSON).content(body), ana.token())
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.transactionDate").value("1900-01-01"));
        send(put("/api/v1/transactions/{id}", id).contentType(MediaType.APPLICATION_JSON).content(body), ana.token())
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.transactionDate").value("1900-01-01"));
    }

    @Test
    void listsFromNewestToOldest() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        // Saved out of date order; the two of the same day come back with the last saved first
        record(ana, "february", "2026-02-01", ana.accountId(), ana.expenseId());
        record(ana, "march first", "2026-03-01", ana.accountId(), ana.expenseId());
        record(ana, "january", "2026-01-01", ana.accountId(), ana.expenseId());
        record(ana, "march second", "2026-03-01", ana.accountId(), ana.expenseId());

        assertEquals(List.of("march second", "march first", "february", "january"), descriptions(ana.token(), ""));
    }

    @Test
    void filtersByEachParameterAndByACombination() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        String savings = createAccount(ana.token());
        record(ana, "january", "2026-01-01", ana.accountId(), ana.expenseId());
        record(ana, "february", "2026-02-01", savings, ana.expenseId());
        record(ana, "march", "2026-03-01", ana.accountId(), ana.incomeId());
        record(ana, "april", "2026-04-01", savings, ana.incomeId());

        assertEquals(List.of("april", "march"), descriptions(ana.token(), "from=2026-02-15"));
        assertEquals(List.of("february", "january"), descriptions(ana.token(), "to=2026-02-15"));
        assertEquals(List.of("april", "february"), descriptions(ana.token(), "accountId=" + savings));
        assertEquals(List.of("february", "january"), descriptions(ana.token(), "categoryId=" + ana.expenseId()));
        assertEquals(List.of("april", "march"), descriptions(ana.token(), "type=INCOME"));
        // Each of these five conditions removes something that the other four would keep
        assertEquals(List.of("february"), descriptions(ana.token(), "from=2026-01-15&to=2026-03-15&accountId="
            + savings + "&categoryId=" + ana.expenseId() + "&type=EXPENSE"));
    }

    @Test
    void includesTheBoundaryDates() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        for (String date : List.of("2026-01-31", "2026-02-01", "2026-02-28", "2026-03-01")) {
            record(ana, date, date, ana.accountId(), ana.expenseId());
        }

        assertEquals(List.of("2026-02-28", "2026-02-01"),
            descriptions(ana.token(), "from=2026-02-01&to=2026-02-28"));
        assertEquals(List.of("2026-02-01"), descriptions(ana.token(), "from=2026-02-01&to=2026-02-01"));
    }

    @Test
    void paginatesWithTheTotals() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        for (int day = 1; day <= 5; day++) {
            record(ana, "day " + day, "2026-01-0" + day, ana.accountId(), ana.expenseId());
        }

        send(get("/api/v1/transactions"), ana.token())
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.size").value(20))
            .andExpect(jsonPath("$.totalElements").value(5))
            .andExpect(jsonPath("$.totalPages").value(1));
        send(get("/api/v1/transactions?page=2&size=2"), ana.token())
            .andExpect(jsonPath("$.page").value(2))
            .andExpect(jsonPath("$.size").value(2))
            .andExpect(jsonPath("$.totalElements").value(5))
            .andExpect(jsonPath("$.totalPages").value(3))
            .andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].description").value("day 1"));
    }

    @Test
    void anotherUserListsNothingEvenFilteringByTheOwnersIds() throws Exception {
        Owner ana = registerOwner("ana@example.com");
        Owner bia = registerOwner("bia@example.com");
        record(ana, "private", "2026-01-01", ana.accountId(), ana.expenseId());

        assertEquals(List.of(), descriptions(bia.token(), ""));
        assertEquals(List.of(), descriptions(bia.token(), "accountId=" + ana.accountId()));
        assertEquals(List.of(), descriptions(bia.token(), "categoryId=" + ana.expenseId()));
    }

    @Test
    void rejectsInvalidPageSizeAndPeriod() throws Exception {
        Owner ana = registerOwner("ana@example.com");

        for (String query : List.of("page=-1", "page=2147483647", "size=0", "size=101",
            "from=2026-02-01&to=2026-01-31", "from=2026-02-30")) {
            send(get("/api/v1/transactions?" + query), ana.token())
                .andExpect(status().isBadRequest());
        }
    }

    @Test
    void rejectsListingWithoutToken() throws Exception {
        mockMvc.perform(get("/api/v1/transactions"))
            .andExpect(status().isUnauthorized());
    }

    private Owner registerOwner(String email) throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Test user", "email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isCreated());

        String login = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email": "%s", "password": "Test-passphrase-42"}
                    """.formatted(email)))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        String token = JsonPath.read(login, "$.accessToken");

        String account = createAccount(token);

        // Registration already creates default categories of both types
        String categories = send(get("/api/v1/categories"), token)
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();

        return new Owner(token, account,
            firstCategory(categories, "EXPENSE"), firstCategory(categories, "INCOME"));
    }

    private String createAccount(String token) throws Exception {
        String response = send(post("/api/v1/accounts")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Wallet", "type": "CASH"}
                    """), token)
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private void deactivate(String resource, String id, String token) throws Exception {
        send(patch("/api/v1/{resource}/{id}/deactivate", resource, id), token)
            .andExpect(status().isOk());
    }

    private ResultActions update(String token, String id, String accountId, String categoryId, String amount)
        throws Exception {
        return send(put("/api/v1/transactions/{id}", id)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body(accountId, categoryId, amount)), token);
    }

    /** The transaction is still the one that createAndGetId saved. */
    private void assertUnchanged(Owner owner, String id) throws Exception {
        send(get("/api/v1/transactions/{id}", id), owner.token())
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.accountId").value(owner.accountId()))
            .andExpect(jsonPath("$.categoryId").value(owner.expenseId()))
            .andExpect(jsonPath("$.amount").value(1.0));
    }

    private void record(Owner owner, String description, String date, String accountId, String categoryId)
        throws Exception {
        send(post("/api/v1/transactions")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"accountId": "%s", "categoryId": "%s", "description": "%s",
                 "amount": 1.00, "transactionDate": "%s"}
                """.formatted(accountId, categoryId, description, date)), owner.token())
            .andExpect(status().isCreated());
    }

    private List<String> descriptions(String token, String query) throws Exception {
        String response = send(get("/api/v1/transactions?" + query), token)
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.items[*].description");
    }

    private static String firstCategory(String categories, String type) {
        return JsonPath.<List<String>>read(categories, "$[?(@.type == '" + type + "')].id").getFirst();
    }

    private static String body(String accountId, String categoryId, String amount) {
        return body(accountId, categoryId, amount, "2026-12-23");
    }

    private static String body(String accountId, String categoryId, String amount, String date) {
        return """
            {"accountId": "%s", "categoryId": "%s", "description": "Lunch",
             "amount": %s, "transactionDate": "%s"}
            """.formatted(accountId, categoryId, amount, date);
    }

    private ResultActions create(String token, String accountId, String categoryId, String amount)
        throws Exception {
        return send(post("/api/v1/transactions")
            .contentType(MediaType.APPLICATION_JSON)
            .content(body(accountId, categoryId, amount)), token);
    }

    private String createAndGetId(Owner owner) throws Exception {
        String response = create(owner.token(), owner.accountId(), owner.expenseId(), "1.00")
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private void assertSaved(int expected) {
        assertEquals(expected,
            jdbcTemplate.queryForObject("select count(*) from financial_transaction", Integer.class));
    }

    private record Owner(String token, String accountId, String expenseId, String incomeId) {
    }
}
