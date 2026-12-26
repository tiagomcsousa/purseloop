package io.github.tiagomcsousa.purseloop.identity.internal.domain;

public class InvitationClosedException extends RuntimeException {

    private final String code;

    InvitationClosedException(String code) {
        super(code);
        this.code = code;
    }

    public String code() {
        return code;
    }
}
