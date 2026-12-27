package com.pfm.auth;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.ByteBuffer;

/** What the attempts of a client are counted by, from its address. */
final class ClientAddressKey {

    private ClientAddressKey() {
    }

    static String of(String address) {
        // IPv4, or not an address: kept as it is
        if (address.indexOf(':') < 0) {
            return address;
        }
        InetAddress parsed;
        try {
            // Reads the text only: no name is ever looked up
            parsed = InetAddress.ofLiteral(address);
        } catch (IllegalArgumentException ex) {
            return address;
        }
        // An IPv4 written as IPv6 is read as IPv4. By its network they would all share one key
        if (parsed instanceof Inet4Address) {
            return parsed.getHostAddress();
        }
        // The first 64 bits of an IPv6 are the network: a client can change the rest at will
        ByteBuffer network = ByteBuffer.wrap(parsed.getAddress(), 0, 8);
        return "%x:%x:%x:%x::/64".formatted(
            network.getShort(), network.getShort(), network.getShort(), network.getShort());
    }
}
