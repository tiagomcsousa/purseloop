CREATE TABLE household_invitation (
    id           uuid PRIMARY KEY,
    space_id     uuid NOT NULL REFERENCES space (id),
    secret_hash  varchar(64) NOT NULL UNIQUE,
    created_at   timestamptz NOT NULL,
    expires_at   timestamptz NOT NULL,
    used_at      timestamptz,
    cancelled_at timestamptz
);
