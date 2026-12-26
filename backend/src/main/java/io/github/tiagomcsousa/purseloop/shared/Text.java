package io.github.tiagomcsousa.purseloop.shared;

public final class Text {

    private Text() {}

    /** Null when nothing visible is left. PostgreSQL cannot store the null character. */
    public static String trimmed(String value) {
        if (value == null) {
            return null;
        }
        var trimmed = value.replace("\0", "").strip();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
