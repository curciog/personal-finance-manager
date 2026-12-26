package com.pfm.dashboard;

import com.pfm.dashboard.dto.DashboardResponse;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.YearMonth;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    // Four digits for the year: YearMonth alone also accepts years that the database cannot hold
    private static final String YEAR_MONTH = "\\d{4}-(0[1-9]|1[0-2])";

    private final DashboardService dashboardService;
    private final Clock clock;

    public DashboardController(DashboardService dashboardService, Clock clock) {
        this.dashboardService = dashboardService;
        this.clock = clock;
    }

    @GetMapping
    public DashboardResponse get(
        @AuthenticationPrincipal Jwt jwt,
        @RequestParam(required = false) @Pattern(regexp = YEAR_MONTH) String month) {
        return dashboardService.get(UUID.fromString(jwt.getSubject()),
            month == null ? YearMonth.now(clock) : YearMonth.parse(month));
    }
}
