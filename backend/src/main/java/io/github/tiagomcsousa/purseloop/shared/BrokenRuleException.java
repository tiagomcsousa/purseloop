package io.github.tiagomcsousa.purseloop.shared;

/** The code is part of the API: the frontend translates it (ADR-0006). Never put the rejected value in it. */
public class BrokenRuleException extends RuntimeException {

    private final String code;

    public BrokenRuleException(String code) {
        super(code);
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static void require(boolean condition, String code) {
        if (!condition) {
            throw new BrokenRuleException(code);
        }
    }
}
