CREATE TABLE category (
                        id         UUID        PRIMARY KEY,
                        user_id    UUID        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
                        name       VARCHAR(60) NOT NULL,
                        type       VARCHAR(10) NOT NULL CONSTRAINT ck_category_type CHECK (type IN ('INCOME', 'EXPENSE')),
                        color      VARCHAR(7)  NOT NULL CONSTRAINT ck_category_color CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
                        icon       VARCHAR(50) NOT NULL,
                        is_default BOOLEAN     NOT NULL DEFAULT FALSE,
                        active     BOOLEAN     NOT NULL DEFAULT TRUE,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uk_category_user_type_name ON category (user_id, type, lower(name));
CREATE UNIQUE INDEX uk_category_id_user_type ON category (id, user_id, type);
