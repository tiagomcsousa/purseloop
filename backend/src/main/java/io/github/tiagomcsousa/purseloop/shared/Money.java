package io.github.tiagomcsousa.purseloop.shared;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import java.util.Currency;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** An exact amount in an ISO 4217 currency (ADR-0005). It is never rounded: too many decimals are an error. */
@Embeddable
public record Money(
        BigDecimal amount, @JdbcTypeCode(SqlTypes.CHAR) Currency currency) {

    private static final int MAX_INPUT_INTEGER_DIGITS = 12;

    public Money {
        require(currency != null, "money.currency.unknown");
        require(amount != null, "money.amount.missing");
        var exact = amount.stripTrailingZeros();
        require(exact.scale() <= currency.getDefaultFractionDigits(), "money.amount.too_many_decimals");
        amount = exact.setScale(currency.getDefaultFractionDigits());
    }

    /** For amounts from outside. Sums may be larger than the largest amount a user can enter. */
    public static Money of(BigDecimal amount, String currencyCode) {
        // Otherwise an amount like 1e2147483647 would be written out digit by digit.
        require(
                amount == null || (long) amount.precision() - amount.scale() <= MAX_INPUT_INTEGER_DIGITS,
                "money.amount.too_large");
        return new Money(amount, currencyOf(currencyCode));
    }

    public boolean isPositive() {
        return amount.signum() > 0;
    }

    public static Currency currencyOf(String code) {
        return Currency.getAvailableCurrencies().stream()
                .filter(currency -> currency.getCurrencyCode().equals(code))
                // Codes such as XXX (no currency) and XAU (gold) have no decimals defined.
                .filter(currency -> currency.getDefaultFractionDigits() >= 0)
                .findFirst()
                .orElseThrow(() -> new BrokenRuleException("money.currency.unknown"));
    }
}
