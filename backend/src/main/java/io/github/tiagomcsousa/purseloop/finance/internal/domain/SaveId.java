package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import java.util.UUID;
import java.util.regex.Pattern;

/** Made by the browser once per form, so that saving again after a lost response stores nothing twice. */
public record SaveId(UUID value) {

    // UUID.fromString also accepts shortened UUIDs, such as 1-1-1-1-1.
    private static final Pattern FORMAT = Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

    public static SaveId parse(String text) {
        require(text != null && FORMAT.matcher(text).matches(), "finance.save_id.invalid");
        return new SaveId(UUID.fromString(text));
    }
}
