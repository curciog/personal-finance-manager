CREATE TABLE account (
                       id              UUID          PRIMARY KEY,
                       user_id         UUID          NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
                       name            VARCHAR(100)  NOT NULL,
                       description     VARCHAR(255),
                       type            VARCHAR(20)   NOT NULL CONSTRAINT ck_account_type CHECK (type IN ('CHECKING', 'SAVINGS', 'CASH', 'INVESTMENT', 'OTHER')),
                       initial_balance NUMERIC(19,2) NOT NULL DEFAULT 0,
                       active          BOOLEAN       NOT NULL DEFAULT TRUE,
                       created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
                       updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uk_account_id_user ON account (id, user_id);
CREATE INDEX idx_account_user ON account (user_id);
