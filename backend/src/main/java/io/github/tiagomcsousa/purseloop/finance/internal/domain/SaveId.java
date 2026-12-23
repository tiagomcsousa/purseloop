package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.util.UUID;

/** Made by the browser once per form, so that saving again after a lost response stores nothing twice. */
public record SaveId(UUID value) {

    public static SaveId parse(String text) {
        try {
            var value = UUID.fromString(text == null ? "" : text);
            // Java also accepts shortened UUIDs such as 1-1-1-1-1.
            if (value.toString().equalsIgnoreCase(text)) {
                return new SaveId(value);
            }
        } catch (IllegalArgumentException exception) {
            // Refused below, like every other invalid ID.
        }
        throw new BrokenRuleException("finance.save_id.invalid");
    }
}
