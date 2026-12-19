package io.github.tiagomcsousa.purseloop.identity;

public class UserNotProvisionedException extends RuntimeException {

    public UserNotProvisionedException() {
        super("The signed-in user does not exist yet");
    }
}
