package com.pfm.dashboard;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.dashboard.dto.DashboardResponse;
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
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class DashboardApiTest {

    private static final ZoneId SAO_PAULO = ZoneId.of("America/Sao_Paulo");

    /** Fixed at 22:00 of June 15 in Sao Paulo, when it is already June 16 in UTC. */
    @TestBean
    private Clock clock;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DashboardService dashboardService;

    private String token;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-06-16T01:00:00Z"), SAO_PAULO);
    }

    @BeforeEach
    void registerUser() throws Exception {
        userRepository.deleteAll();
        token = register("ana@example.com");
    }

    @Test
    void lastDayOfAMonthAndFirstOfTheNextFallInDifferentMonths() throws Exception {
        String account = createAccount("1000.00");
        record(account, category("EXPENSE"), "10.00", "2026-04-30");
        record(account, category("EXPENSE"), "20.00", "2026-05-01");

        dashboard("2026-05")
            .andExpect(jsonPath("$.expense").value(20.0))
            .andExpect(jsonPath("$.expensesByCategory[0].total").value(20.0))
            .andExpect(jsonPath("$.monthlyTotals[4].month").value("2026-04"))
            .andExpect(jsonPath("$.monthlyTotals[4].expense").value(10.0))
            .andExpect(jsonPath("$.monthlyTotals[5].month").value("2026-05"))
            .andExpect(jsonPath("$.monthlyTotals[5].expense").value(20.0));
        dashboard("2026-04")
            .andExpect(jsonPath("$.expense").value(10.0))
            .andExpect(jsonPath("$.expensesByCategory[0].total").value(10.0));
    }

    @Test
    void futureTransactionsDoNotCount() throws Exception {
        String account = createAccount("100.00");
        record(account, category("INCOME"), "50.00", "2026-06-15");
        record(account, category("EXPENSE"), "30.00", "2026-06-15");
        // Tomorrow in Sao Paulo, although it is already this date in UTC
        record(account, category("EXPENSE"), "400.00", "2026-06-16");
        record(account, category("INCOME"), "900.00", "2026-07-01");

        dashboard("2026-06")
            .andExpect(jsonPath("$.totalBalance").value(120.0))
            .andExpect(jsonPath("$.income").value(50.0))
            .andExpect(jsonPath("$.expense").value(30.0))
            .andExpect(jsonPath("$.result").value(20.0))
            .andExpect(jsonPath("$.expensesByCategory[0].total").value(30.0));
        dashboard("2026-07")
            .andExpect(jsonPath("$.totalBalance").value(120.0))
            .andExpect(jsonPath("$.income").value(0))
            .andExpect(jsonPath("$.expense").value(0))
            .andExpect(jsonPath("$.expensesByCategory").isEmpty());
    }

    @Test
    void inJanuaryTheSeriesIncludesMonthsOfThePreviousYear() throws Exception {
        String account = createAccount("1000.00");
        record(account, category("EXPENSE"), "5.00", "2025-07-31");
        record(account, category("EXPENSE"), "10.00", "2025-08-01");
        record(account, category("EXPENSE"), "20.00", "2025-12-31");
        record(account, category("EXPENSE"), "30.00", "2026-01-01");

        String response = body(dashboard("2026-01"));

        assertEquals(List.of("2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01"),
            JsonPath.<List<String>>read(response, "$.monthlyTotals[*].month"));
        assertEquals(List.of(10.0, 0.0, 0.0, 0.0, 20.0, 30.0),
            amounts(response, "$.monthlyTotals[*].expense"));
    }

    @Test
    void newUserReceivesZerosAndNoCategory() throws Exception {
        String response = body(send(get("/api/v1/dashboard"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.month").value("2026-06"))
            .andExpect(jsonPath("$.totalBalance").value(0))
            .andExpect(jsonPath("$.income").value(0))
            .andExpect(jsonPath("$.expense").value(0))
            .andExpect(jsonPath("$.result").value(0))
            .andExpect(jsonPath("$.expensesByCategory").isEmpty())
            .andExpect(jsonPath("$.hasAccounts").value(false))
            .andExpect(jsonPath("$.hasTransactions").value(false)));

        List<Double> zeros = Collections.nCopies(6, 0.0);
        assertEquals(zeros, amounts(response, "$.monthlyTotals[*].income"));
        assertEquals(zeros, amounts(response, "$.monthlyTotals[*].expense"));
    }

    @Test
    void dataOfAnotherUserDoesNotEnter() throws Exception {
        String ana = token;
        String anaAccount = createAccount("100.00");
        record(anaAccount, category("INCOME"), "500.00", "2026-06-10");
        record(anaAccount, category("EXPENSE"), "40.00", "2026-06-10");

        token = register("bia@example.com");
        Map<String, Object> biaCategory = category("EXPENSE");
        record(createAccount("7.00"), biaCategory, "1.00", "2026-06-10");

        dashboard("2026-06")
            .andExpect(jsonPath("$.totalBalance").value(6.0))
            .andExpect(jsonPath("$.income").value(0))
            .andExpect(jsonPath("$.expense").value(1.0))
            .andExpect(jsonPath("$.expensesByCategory.length()").value(1))
            .andExpect(jsonPath("$.expensesByCategory[0].categoryId").value(biaCategory.get("id")))
            .andExpect(jsonPath("$.expensesByCategory[0].name").value(biaCategory.get("name")))
            .andExpect(jsonPath("$.expensesByCategory[0].color").value(biaCategory.get("color")));

        token = ana;
        dashboard("2026-06")
            .andExpect(jsonPath("$.totalBalance").value(560.0))
            .andExpect(jsonPath("$.income").value(500.0))
            .andExpect(jsonPath("$.expense").value(40.0))
            .andExpect(jsonPath("$.expensesByCategory.length()").value(1));

        // The accounts and transactions of the others do not make someone a user who has started
        token = register("carla@example.com");
        dashboard("2026-06")
            .andExpect(jsonPath("$.hasAccounts").value(false))
            .andExpect(jsonPath("$.hasTransactions").value(false));
    }

    /**
     * The clock of the other tests is in June in both zones, so this one calls the controller with a
     * clock at the turn of the month: 22:00 of June 30 in Sao Paulo, already July in UTC.
     */
    @Test
    void withoutMonthTheCurrentMonthFollowsTheZoneOfTheClock() {
        Clock turnOfTheMonth = Clock.fixed(Instant.parse("2026-07-01T01:00:00Z"), SAO_PAULO);
        Jwt jwt = Jwt.withTokenValue("not-used")
            .header("alg", "HS256")
            .subject(UUID.randomUUID().toString())
            .build();

        DashboardResponse response = new DashboardController(dashboardService, turnOfTheMonth).get(jwt, null);

        assertEquals(YearMonth.of(2026, 6), response.month());
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "abc", "2026", "2026-13", "2026-00", "2026-1", "12-2026", "2026-12-01", "+999999999-12"
    })
    void invalidMonthIsABadRequest(String month) throws Exception {
        send(get("/api/v1/dashboard").param("month", month))
            .andExpect(status().isBadRequest());
    }

    @Test
    void withoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/dashboard"))
            .andExpect(status().isUnauthorized());
    }

    private ResultActions dashboard(String month) throws Exception {
        return send(get("/api/v1/dashboard").param("month", month))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.month").value(month));
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private String register(String email) throws Exception {
        String credentials = """
            {"name": "Name", "email": "%s", "password": "Test-passphrase-42"}
            """.formatted(email);
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials))
            .andExpect(status().isCreated());
        return JsonPath.read(body(mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content(credentials))), "$.accessToken");
    }

    private String createAccount(String initialBalance) throws Exception {
        return JsonPath.read(body(send(post("/api/v1/accounts")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "Wallet", "type": "CASH", "initialBalance": %s}
                """.formatted(initialBalance)))
            .andExpect(status().isCreated())), "$.id");
    }

    /** One of the categories that every user starts with. */
    private Map<String, Object> category(String type) throws Exception {
        return JsonPath.<List<Map<String, Object>>>read(
            body(send(get("/api/v1/categories"))), "$[?(@.type == '" + type + "')]").getFirst();
    }

    private void record(String account, Map<String, Object> category, String amount, String date)
        throws Exception {
        send(post("/api/v1/transactions")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"accountId": "%s", "categoryId": "%s", "type": "%s", "description": "Entry",
                 "amount": %s, "transactionDate": "%s"}
                """.formatted(account, category.get("id"), category.get("type"), amount, date)))
            .andExpect(status().isCreated());
    }

    private static List<Double> amounts(String json, String path) {
        return JsonPath.<List<Number>>read(json, path).stream().map(Number::doubleValue).toList();
    }

    private static String body(ResultActions actions) throws Exception {
        return actions.andReturn().getResponse().getContentAsString();
    }
}
