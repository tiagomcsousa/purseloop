CREATE TABLE space (
    id         uuid PRIMARY KEY,
    type       varchar(20) NOT NULL,
    created_at timestamptz NOT NULL
);
