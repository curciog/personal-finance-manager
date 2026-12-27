package com.pfm.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Refuses the requests that a browser sends for a page of another origin. It writes these headers
 * itself, and a page cannot forge them.
 */
class SameOriginInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request,
                             HttpServletResponse response,
                             Object handler) {
        String fetchSite = request.getHeader("Sec-Fetch-Site");
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        boolean allowed;
        if (fetchSite != null) {
            allowed = fetchSite.equals("same-origin");
        } else if (origin != null) {
            // Older browsers send only this one
            allowed = isSameAddress(origin, request.getHeader(HttpHeaders.HOST));
        } else {
            // Not a browser, so it carries the cookie of nobody else
            allowed = true;
        }
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Request from another origin");
        }
        return true;
    }

    /** Compares the address and port of an origin, such as https://example.com, with a Host. */
    private static boolean isSameAddress(String origin, String host) {
        int separator = origin.indexOf("://");
        // Without it there is no address, as in "null"
        if (separator < 0 || host == null) {
            return false;
        }
        String defaultPort = origin.startsWith("https:") ? ":443" : ":80";
        return withoutSuffix(origin.substring(separator + 3), defaultPort)
            .equalsIgnoreCase(withoutSuffix(host, defaultPort));
    }

    // The default port of the scheme may be written or left out
    private static String withoutSuffix(String address, String suffix) {
        return address.endsWith(suffix)
            ? address.substring(0, address.length() - suffix.length())
            : address;
    }
}
