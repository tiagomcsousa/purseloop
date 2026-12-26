-- The primary key allows one household for each user, also when two requests arrive at once.
CREATE TABLE household_member (
    user_id      uuid PRIMARY KEY REFERENCES app_user (id),
    space_id     uuid NOT NULL REFERENCES space (id),
    display_name varchar(50) NOT NULL
);
