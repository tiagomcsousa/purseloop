CREATE TABLE entry_share (
    entry_id uuid NOT NULL REFERENCES entry (id),
    user_id  uuid NOT NULL REFERENCES app_user (id),
    space_id uuid NOT NULL REFERENCES space (id),
    amount   numeric(16, 4) NOT NULL,
    PRIMARY KEY (entry_id, user_id)
);
