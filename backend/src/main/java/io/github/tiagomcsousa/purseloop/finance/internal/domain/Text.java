package io.github.tiagomcsousa.purseloop.finance.internal.domain;

final class Text {

    private Text() {}

    /** Null when nothing visible is left. PostgreSQL cannot store the null character. */
    static String trimmed(String value) {
        if (value == null) {
            return null;
        }
        var trimmed = value.replace("\0", "").strip();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
