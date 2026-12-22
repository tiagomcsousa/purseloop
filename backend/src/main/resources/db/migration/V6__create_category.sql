-- The unique key stops two parallel first requests from creating the starter set twice,
-- and also serves "which categories does this space have?".
CREATE TABLE category (
    id          uuid PRIMARY KEY,
    space_id    uuid NOT NULL REFERENCES space (id),
    kind        varchar(20) NOT NULL,
    starter_key varchar(20),
    icon        varchar(20) NOT NULL,
    colour      varchar(20) NOT NULL,
    UNIQUE (space_id, kind, starter_key)
);
