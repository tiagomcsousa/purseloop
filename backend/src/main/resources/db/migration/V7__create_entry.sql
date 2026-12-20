CREATE TABLE entry (
    id           uuid PRIMARY KEY,
    space_id     uuid NOT NULL REFERENCES space (id),
    kind         varchar(20) NOT NULL,
    amount       numeric(16, 4) NOT NULL,
    currency     char(3) NOT NULL,
    entry_date   date NOT NULL,
    category_id  uuid NOT NULL REFERENCES category (id),
    counterparty varchar(100),
    description  varchar(200)
);
