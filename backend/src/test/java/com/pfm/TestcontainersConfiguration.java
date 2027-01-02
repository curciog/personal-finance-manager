package com.pfm;

import java.util.Map;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    // "resource": Spring closes the container, which is a bean, along with the context
    @SuppressWarnings("resource")
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgresContainer() {
        // The test data is thrown away: kept in memory, a slow disk does not delay each startup
        return new PostgreSQLContainer("postgres:18").withTmpFs(Map.of("/var/lib/postgresql", "rw"));
    }
}
