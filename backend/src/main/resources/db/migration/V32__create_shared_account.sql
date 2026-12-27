CREATE TABLE shared_account (
    id         uuid PRIMARY KEY,
    space_id   uuid NOT NULL UNIQUE REFERENCES space (id),
    enabled    boolean NOT NULL,
    changed_at timestamptz NOT NULL
);
