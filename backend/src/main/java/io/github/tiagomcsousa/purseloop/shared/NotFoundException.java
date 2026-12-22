package io.github.tiagomcsousa.purseloop.shared;

public class NotFoundException extends RuntimeException {

    private final String code;

    public NotFoundException(String code) {
        super(code);
        this.code = code;
    }

    public String code() {
        return code;
    }
}
