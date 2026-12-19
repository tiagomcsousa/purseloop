package io.github.tiagomcsousa.purseloop.identity;

import java.util.Set;
import java.util.UUID;

public interface CurrentUser {

    UUID id();

    Set<UUID> spaceIds();
}
