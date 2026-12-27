CREATE TABLE usual_split_member (
    usual_split_id uuid NOT NULL REFERENCES usual_split (id),
    user_id        uuid NOT NULL REFERENCES app_user (id),
    space_id       uuid NOT NULL REFERENCES space (id),
    in_split       boolean NOT NULL,
    percentage     numeric(5, 2),
    PRIMARY KEY (usual_split_id, user_id)
);
