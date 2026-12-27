package com.pfm.auth;

import com.pfm.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;

// A real server: the address of the client is resolved by Tomcat, which MockMvc does not go through.
// The requests of the test arrive from the loopback, trusted as a proxy by application.yaml
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "app.rate-limit.register-per-ip.max-attempts=1")
@Import(TestcontainersConfiguration.class)
class TrustedProxyApiTest {

    private final HttpClient client = HttpClient.newHttpClient();

    @Value("${local.server.port}")
    private int port;

    @Test
    void countsEachClientBehindTheProxyApart() throws Exception {
        assertEquals(201, register("first@example.com", "203.0.113.1"));
        assertEquals(429, register("second@example.com", "203.0.113.1"));

        assertEquals(201, register("third@example.com", "203.0.113.2"));
    }

    @Test
    void ignoresTheAddressesTheClientWroteBeforeTheOneTheProxyAdded() throws Exception {
        assertEquals(201, register("fourth@example.com", "198.51.100.1, 203.0.113.3"));

        assertEquals(429, register("fifth@example.com", "198.51.100.2, 203.0.113.3"));
    }

    @Test
    void countsTheClientsOfAnIpv6NetworkAsOne() throws Exception {
        assertEquals(201, register("sixth@example.com", "2001:db8:0:1::7"));

        assertEquals(429, register("seventh@example.com", "2001:db8:0:1::8"));
    }

    private int register(String email, String forwardedFor) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest
            .newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/auth/register"))
            .header("Content-Type", "application/json")
            .header("X-Forwarded-For", forwardedFor)
            .POST(HttpRequest.BodyPublishers.ofString("""
                {"name": "Ana", "email": "%s", "password": "Test-passphrase-42"}
                """.formatted(email)))
            .build();
        return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }
}
