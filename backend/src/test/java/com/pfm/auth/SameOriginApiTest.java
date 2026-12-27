package com.pfm.auth;

import com.jayway.jsonpath.JsonPath;
import com.pfm.TestcontainersConfiguration;
import com.pfm.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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

    private static final String CREDENTIALS = """
        {"email": "ana@example.com", "password": "Test-passphrase-42"}
        """;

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
        mockMvc.perform(from("logout", fetchSite, origin, host))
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
        mockMvc.perform(from("logout", fetchSite, origin, host))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.detail").value("Request from another origin"))
            // So a forged logout cannot clear the cookie either
            .andExpect(header().doesNotExist("Set-Cookie"));
    }

    @ParameterizedTest
    @CsvSource({
        "refresh, same-site",
        "refresh, cross-site",
        "logout,  same-site",
        "logout,  cross-site",
        "login,   same-site",
        "login,   cross-site"
    })
    void leavesTheSessionAsItWasWhenItRefuses(String endpoint, String fetchSite) throws Exception {
        MvcResult session = signIn();

        // With all that would let each endpoint act on the session
        mockMvc.perform(post("/api/v1/auth/" + endpoint)
                .header("Sec-Fetch-Site", fetchSite)
                .cookie(cookie(session))
                .contentType(MediaType.APPLICATION_JSON)
                .content(CREDENTIALS))
            .andExpect(status().isForbidden())
            .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.title").value("Forbidden"))
            .andExpect(header().doesNotExist("Set-Cookie"));

        String accessToken =
            JsonPath.read(session.getResponse().getContentAsString(), "$.accessToken");
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
            .andExpect(status().isOk());
        // A rotated or revoked token would be refused here
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(cookie(session)))
            .andExpect(status().isOk());
    }

    @ParameterizedTest
    @CsvSource({
        "same-origin, ,                        app.example.com",
        "           , https://app.example.com, app.example.com",
        "           ,                        , app.example.com"
    })
    void refreshesAndLogsOutWhenItLetsThrough(String fetchSite, String origin, String host)
        throws Exception {
        Cookie first = cookie(signIn());

        Cookie renewed = cookie(mockMvc
            .perform(from("refresh", fetchSite, origin, host).cookie(first))
            .andExpect(status().isOk())
            .andReturn());
        mockMvc.perform(from("logout", fetchSite, origin, host).cookie(renewed))
            .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/auth/refresh").cookie(renewed))
            .andExpect(status().isUnauthorized());
    }

    private MvcResult signIn() throws Exception {
        userRepository.deleteAll();
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name": "Ana", "email": "ana@example.com", "password": "Test-passphrase-42"}
                    """))
            .andExpect(status().isCreated());
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(CREDENTIALS))
            .andExpect(status().isOk())
            .andReturn();
    }

    private static Cookie cookie(MvcResult result) {
        return result.getResponse().getCookie(RefreshTokenCookie.NAME);
    }

    private static MockHttpServletRequestBuilder from(String endpoint, String fetchSite,
                                                      String origin, String host) {
        MockHttpServletRequestBuilder request = post("/api/v1/auth/" + endpoint);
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
