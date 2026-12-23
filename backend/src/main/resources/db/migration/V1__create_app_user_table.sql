CREATE TABLE app_user (
                        id            UUID         PRIMARY KEY,
                        name          VARCHAR(100) NOT NULL,
                        email         VARCHAR(254) NOT NULL,
                        password_hash VARCHAR(100) NOT NULL,
                        created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
                        updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uk_app_user_email ON app_user (lower(email));
