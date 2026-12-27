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

// The requests of the test arrive from the loopback, which here is not a trusted proxy
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.rate-limit.register-per-ip.max-attempts=1",
        "server.tomcat.remoteip.internal-proxies=192.0.2.1/32"
    })
@Import(TestcontainersConfiguration.class)
class UntrustedProxyApiTest {

    private final HttpClient client = HttpClient.newHttpClient();

    @Value("${local.server.port}")
    private int port;

    @Test
    void doesNotBelieveTheForwardedAddress() throws Exception {
        assertEquals(201, register("first@example.com", "203.0.113.1"));

        assertEquals(429, register("second@example.com", "203.0.113.2"));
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
