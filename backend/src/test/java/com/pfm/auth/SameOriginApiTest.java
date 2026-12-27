package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// With the logout, which needs no account and answers 204 when it is let through
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SameOriginApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    // An empty column is a header that is not sent
    @ParameterizedTest
    @CsvSource({
        "same-origin, ,                             app.example.com",
        // Sec-Fetch-Site decides, whatever the Origin says
        "same-origin, https://evil.example,         app.example.com",
        "           , https://app.example.com,      app.example.com",
        "           , https://APP.example.com,      app.example.com",
        "           , https://app.example.com,      app.example.com:443",
        "           , http://app.example.com,       app.example.com:80",
        "           , http://localhost:4200,        localhost:4200",
        "           , http://[::1]:4200,            [::1]:4200",
        "           ,                             , app.example.com"
    })
    void letsThrough(String fetchSite, String origin, String host) throws Exception {
        mockMvc.perform(logout(fetchSite, origin, host))
            .andExpect(status().isNoContent());
    }

    @ParameterizedTest
    @CsvSource({
        "cross-site,  ,                               app.example.com",
        "same-site,   ,                               app.example.com",
        "none,        ,                               app.example.com",
        "cross-site,  https://app.example.com,        app.example.com",
        "          ,  https://evil.example,           app.example.com",
        "          ,  https://sub.app.example.com,    app.example.com",
        "          ,  https://app.example.com.evil.example, app.example.com",
        "          ,  http://localhost:4300,          localhost:4200",
        "          ,  https://app.example.com:8443,   app.example.com",
        "          ,  https://app.example.com:80,     app.example.com",
        "          ,  null,                           app.example.com",
        "          ,  null,                           null",
        "          ,  https://app.example.com,        "
    })
    void refuses(String fetchSite, String origin, String host) throws Exception {
        mockMvc.perform(logout(fetchSite, origin, host))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.detail").value("Request from another origin"))
            // So a forged logout cannot clear the cookie either
            .andExpect(header().doesNotExist("Set-Cookie"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"refresh", "logout", "login"})
    void leavesTheSessionAsItWasWhenItRefuses(String endpoint) throws Exception {
        userRepository.deleteAll();
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Ana", "email": "ana@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isCreated());
        String credentials = """
            {"email": "ana@example.com", "password": "Test-passphrase-42"}
            """;
        MvcResult session = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials))
            .andExpect(status().isOk())
            .andReturn();
        Cookie cookie = session.getResponse().getCookie(RefreshTokenCookie.NAME);
        String accessToken =
            JsonPath.read(session.getResponse().getContentAsString(), "$.accessToken");

        // With all that would let each endpoint act on the session
        mockMvc.perform(post("/api/v1/auth/" + endpoint)
                .header("Sec-Fetch-Site", "cross-site")
                .cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials))
            .andExpect(status().isForbidden())
            .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.title").value("Forbidden"))
            .andExpect(header().doesNotExist("Set-Cookie"));

        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
            .andExpect(status().isOk());
        // A rotated or revoked token would be refused here
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie))
            .andExpect(status().isOk());
    }

    private static MockHttpServletRequestBuilder logout(String fetchSite, String origin,
                                                        String host) {
        MockHttpServletRequestBuilder request = post("/api/v1/auth/logout");
        if (fetchSite != null) {
            request.header("Sec-Fetch-Site", fetchSite);
        }
        if (origin != null) {
            request.header("Origin", origin);
        }
        if (host != null) {
            request.header("Host", host);
        }
        return request;
    }
}
