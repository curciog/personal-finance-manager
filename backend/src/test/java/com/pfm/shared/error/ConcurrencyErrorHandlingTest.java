package com.pfm.shared.error;

import jakarta.servlet.ServletException;
import org.hibernate.exception.LockAcquisitionException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Only real data conflicts are the client's to solve; other lock failures stay server errors. */
class ConcurrencyErrorHandlingTest {

    @Test
    void staleVersionAnswers409() throws Exception {
        mockMvcThrowing(new OptimisticLockingFailureException("stale"))
            .perform(get("/fail"))
            .andExpect(status().isConflict());
    }

    @Test
    void serializationFailureAnswers409() throws Exception {
        mockMvcThrowing(lockFailure("40001"))
            .perform(get("/fail"))
            .andExpect(status().isConflict());
    }

    @Test
    void serializationFailureWithADeeperCauseAnswers409() throws Exception {
        SQLException fromDatabase = new SQLException("from the database", "40001");
        fromDatabase.initCause(new IllegalStateException("whatever the driver wraps"));

        mockMvcThrowing(lockFailure(fromDatabase))
            .perform(get("/fail"))
            .andExpect(status().isConflict());
    }

    @Test
    void deadlockStaysAServerError() {
        assertNotHandled(lockFailure("40P01"));
    }

    @Test
    void lockTimeoutStaysAServerError() {
        assertNotHandled(lockFailure("55P03"));
    }

    private static CannotAcquireLockException lockFailure(String sqlState) {
        return lockFailure(new SQLException("from the database", sqlState));
    }

    // The same layers as in the application: Spring, then Hibernate, then the driver
    private static CannotAcquireLockException lockFailure(SQLException fromDatabase) {
        return new CannotAcquireLockException("lock failure",
            new LockAcquisitionException("could not execute statement", fromDatabase));
    }

    /** Unhandled by the advice, so the servlet container turns it into a 500. */
    private static void assertNotHandled(ConcurrencyFailureException failure) {
        ServletException error = assertThrows(ServletException.class,
            () -> mockMvcThrowing(failure).perform(get("/fail")));

        assertSame(failure, error.getCause());
    }

    private static MockMvc mockMvcThrowing(RuntimeException failure) {
        return MockMvcBuilders.standaloneSetup(new FailingController(failure))
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();
    }

    @RestController
    static class FailingController {

        private final RuntimeException failure;

        FailingController(RuntimeException failure) {
            this.failure = failure;
        }

        @GetMapping("/fail")
        void fail() {
            throw failure;
        }
    }
}
