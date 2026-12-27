CREATE TABLE transfer (
    id            uuid PRIMARY KEY,
    space_id      uuid NOT NULL REFERENCES space (id),
    -- Nullable: the shared account can be one side.
    from_user_id  uuid REFERENCES app_user (id),
    to_user_id    uuid REFERENCES app_user (id),
    amount        numeric(16, 4) NOT NULL,
    currency      char(3) NOT NULL,
    transfer_date date NOT NULL,
    added_by      uuid NOT NULL REFERENCES app_user (id),
    save_id       uuid NOT NULL,
    changed_at    timestamptz NOT NULL,
    UNIQUE (space_id, save_id)
);
