-- The primary key also stops two parallel first sign-ins from creating two users.
CREATE TABLE sign_in_identity (
    issuer  varchar(255) NOT NULL,
    subject varchar(255) NOT NULL,
    user_id uuid NOT NULL REFERENCES app_user (id),
    PRIMARY KEY (issuer, subject)
);
