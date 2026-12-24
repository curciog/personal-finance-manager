package com.pfm.shared.time;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

/**
 * Inject this clock to know what day it is, instead of using the zone of the server: a server in
 * UTC is already on the next day during the evening in Brazil.
 */
@Configuration
@EnableConfigurationProperties(TimeProperties.class)
public class ClockConfig {

    @Bean
    Clock clock(TimeProperties properties) {
        return Clock.system(properties.timeZone());
    }
}
