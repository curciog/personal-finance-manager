package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
