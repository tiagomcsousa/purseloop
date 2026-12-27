package io.github.tiagomcsousa.purseloop.finance.internal.web;

import java.math.BigDecimal;

final class Percentages {

    private Percentages() {}

    /** As the user typed it, for example 60 and not 60.00. */
    static String text(BigDecimal percentage) {
        return percentage == null ? null : percentage.stripTrailingZeros().toPlainString();
    }
}
