-- user_id comes first, so the primary key serves "which spaces can this user access?".
CREATE TABLE membership (
    user_id  uuid NOT NULL REFERENCES app_user (id),
    space_id uuid NOT NULL REFERENCES space (id),
    role     varchar(20) NOT NULL,
    PRIMARY KEY (user_id, space_id)
);
