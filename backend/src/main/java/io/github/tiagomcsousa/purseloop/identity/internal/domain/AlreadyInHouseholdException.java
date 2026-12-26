package io.github.tiagomcsousa.purseloop.identity.internal.domain;

public class AlreadyInHouseholdException extends RuntimeException {

    private final String code;

    private AlreadyInHouseholdException(String code) {
        super(code);
        this.code = code;
    }

    public static AlreadyInHouseholdException sameHousehold() {
        return new AlreadyInHouseholdException("identity.invitation.already_member");
    }

    public static AlreadyInHouseholdException otherHousehold() {
        return new AlreadyInHouseholdException("identity.invitation.other_household");
    }

    public String code() {
        return code;
    }
}
