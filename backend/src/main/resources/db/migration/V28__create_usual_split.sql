CREATE TABLE usual_split (
    id         uuid PRIMARY KEY,
    space_id   uuid NOT NULL UNIQUE REFERENCES space (id),
    method     varchar(20) NOT NULL,
    changed_at timestamptz NOT NULL
);
