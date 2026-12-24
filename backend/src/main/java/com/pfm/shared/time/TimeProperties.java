package com.pfm.shared.time;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.ZoneId;

@ConfigurationProperties("app")
public record TimeProperties(@DefaultValue("America/Sao_Paulo") ZoneId timeZone) {
}
