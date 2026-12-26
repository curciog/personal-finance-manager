package com.pfm.dashboard;

import com.jayway.jsonpath.JsonPath;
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
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class DashboardApiTest {

    /** Fixed at 22:00 of June 30 in Sao Paulo, when it is already July in UTC. */
    @TestBean
    private Clock clock;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-07-01T01:00:00Z"), ZoneId.of("America/Sao_Paulo"));
    }

    @BeforeEach
    void registerUser() throws Exception {
        userRepository.deleteAll();
        token = register("ana@example.com");
    }

    @Test
    void withoutMonthAnswersTheCurrentMonthInTheZoneOfTheClock() throws Exception {
        dashboard(get("/api/v1/dashboard"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.month").value("2026-06"));
    }

    @Test
    void answersTheRequestedMonthOfTheUserOfTheToken() throws Exception {
        recordExpense("40.00", "2026-03-10");

        dashboard(get("/api/v1/dashboard").param("month", "2026-03"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.month").value("2026-03"))
            .andExpect(jsonPath("$.totalBalance").value(60.0))
            .andExpect(jsonPath("$.income").value(0))
            .andExpect(jsonPath("$.expense").value(40.0))
            .andExpect(jsonPath("$.result").value(-40.0))
            .andExpect(jsonPath("$.expensesByCategory.length()").value(1))
            .andExpect(jsonPath("$.expensesByCategory[0].categoryId").isNotEmpty())
            .andExpect(jsonPath("$.expensesByCategory[0].name").isNotEmpty())
            .andExpect(jsonPath("$.expensesByCategory[0].color").isNotEmpty())
            .andExpect(jsonPath("$.expensesByCategory[0].total").value(40.0))
            .andExpect(jsonPath("$.monthlyTotals.length()").value(6))
            .andExpect(jsonPath("$.monthlyTotals[0].month").value("2025-10"))
            .andExpect(jsonPath("$.monthlyTotals[5].month").value("2026-03"))
            .andExpect(jsonPath("$.monthlyTotals[5].expense").value(40.0));

        token = register("bia@example.com");
        dashboard(get("/api/v1/dashboard").param("month", "2026-03"))
            .andExpect(jsonPath("$.totalBalance").value(0))
            .andExpect(jsonPath("$.expense").value(0))
            .andExpect(jsonPath("$.expensesByCategory.length()").value(0));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "abc", "2026", "2026-13", "2026-00", "2026-1", "12-2026", "2026-12-01", "+999999999-12"
    })
    void invalidMonthIsABadRequest(String month) throws Exception {
        dashboard(get("/api/v1/dashboard").param("month", month))
            .andExpect(status().isBadRequest());
    }

    @Test
    void withoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/dashboard"))
            .andExpect(status().isUnauthorized());
    }

    private ResultActions dashboard(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private String register(String email) throws Exception {
        String credentials = """
            {"name": "Name", "email": "%s", "password": "Password123"}
            """.formatted(email);
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials))
            .andExpect(status().isCreated());
        return JsonPath.read(body(mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content(credentials))), "$.accessToken");
    }

    /** From a new account with 100.00, in one of the categories that every user starts with. */
    private void recordExpense(String amount, String date) throws Exception {
        String account = JsonPath.read(body(dashboard(post("/api/v1/accounts")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name": "Wallet", "type": "CASH", "initialBalance": 100.00}
                """))), "$.id");
        String category = JsonPath.<List<String>>read(
            body(dashboard(get("/api/v1/categories"))), "$[?(@.type == 'EXPENSE')].id").getFirst();

        dashboard(post("/api/v1/transactions")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"accountId": "%s", "categoryId": "%s", "type": "EXPENSE", "description": "Entry",
                 "amount": %s, "transactionDate": "%s"}
                """.formatted(account, category, amount, date)))
            .andExpect(status().isCreated());
    }

    private static String body(ResultActions actions) throws Exception {
        return actions.andReturn().getResponse().getContentAsString();
    }
}
