package br.com.mise.print.freneze;

import java.net.URI;
import java.util.Base64;

final class PrintCommand {
    private static final int MAX_URL_LENGTH = 60000;

    final byte[] bytes;
    final boolean clearQueue;

    private PrintCommand(byte[] bytes, boolean clearQueue) {
        this.bytes = bytes;
        this.clearQueue = clearQueue;
    }

    static PrintCommand parse(String url) {
        if (url.length() > MAX_URL_LENGTH) throw new IllegalArgumentException("Print payload is too large");
        URI uri = URI.create(url);
        if (!"miseprint".equals(uri.getScheme()) || uri.getFragment() != null ||
            uri.getPath() == null || !uri.getPath().isEmpty()) {
            throw new IllegalArgumentException("Unknown print command");
        }

        String query = uri.getRawQuery();
        if ("clear-queue".equals(uri.getRawAuthority()) && query == null) {
            return new PrintCommand(null, true);
        }
        if (!"print".equals(uri.getRawAuthority()) || query == null ||
            !query.startsWith("data=") || query.indexOf('&') >= 0) {
            throw new IllegalArgumentException("Invalid print payload");
        }

        byte[] bytes = Base64.getDecoder().decode(uri.getQuery().substring(5));
        if (bytes.length == 0) throw new IllegalArgumentException("Empty print payload");
        return new PrintCommand(bytes, false);
    }
}
