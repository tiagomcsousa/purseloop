package io.github.tiagomcsousa.purseloop.identity.internal.domain;

/** The invitation existed, but was used, cancelled or has expired. */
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
