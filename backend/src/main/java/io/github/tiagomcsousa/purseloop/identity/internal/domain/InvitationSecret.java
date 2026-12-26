package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Lets its holder join a household, so only its hash is stored and it is never logged. */
public record InvitationSecret(String value) {

    private static final int BYTES = 32;

    public InvitationSecret {
        if (value == null) {
            throw new InvitationNotFoundException();
        }
    }

    public static InvitationSecret random() {
        var bytes = new byte[BYTES];
        // Not a constant: with Lambda SnapStart, restored instances would share its state.
        new SecureRandom().nextBytes(bytes);
        return new InvitationSecret(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    }

    /** Without a salt or a slow algorithm, because a random secret of this length cannot be guessed. */
    public String hash() {
        try {
            var digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    @Override
    public String toString() {
        return "InvitationSecret[hidden]";
    }
}
