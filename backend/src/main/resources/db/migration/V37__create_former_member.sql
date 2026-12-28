-- Not in household_member, because its primary key allows one household for each user.
CREATE TABLE former_member (
    space_id     uuid NOT NULL REFERENCES space (id),
    user_id      uuid NOT NULL REFERENCES app_user (id),
    display_name varchar(50) NOT NULL,
    PRIMARY KEY (space_id, user_id)
);
