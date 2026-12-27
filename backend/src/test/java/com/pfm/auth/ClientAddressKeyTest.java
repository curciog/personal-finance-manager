package com.pfm.auth;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ClientAddressKeyTest {

    @ParameterizedTest
    @CsvSource({
        "203.0.113.7,          203.0.113.7",
        "2001:db8:0:1::7,      2001:db8:0:1::/64",
        // The same network, written in full, in upper case and with another host
        "2001:0DB8:0000:0001:ffff:ffff:ffff:ffff, 2001:db8:0:1::/64",
        "2001:db8:0:2::7,      2001:db8:0:2::/64",
        "fedc:ba98:7654:3210::1, fedc:ba98:7654:3210::/64",
        "0:0:0:0:0:0:0:1,      0:0:0:0::/64",
        "::ffff:203.0.113.7,   203.0.113.7",
        "::ffff:cb00:7107,     203.0.113.7"
    })
    void givesTheKeyOfTheAddress(String address, String key) {
        assertEquals(key, ClientAddressKey.of(address));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "unknown", "localhost", "999.0.0.1", "a:b", "2001:db8::g", ":::"})
    void keepsATextThatIsNotAnAddress(String text) {
        assertEquals(text, ClientAddressKey.of(text));
    }
}
