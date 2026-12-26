package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.shared.Text;

public record DisplayName(String value) {

    private static final int MAX_LENGTH = 50;

    public DisplayName {
        value = Text.trimmed(value);
        require(value != null, "identity.household.display_name_missing");
        require(value.length() <= MAX_LENGTH, "identity.household.display_name_too_long");
    }
}
