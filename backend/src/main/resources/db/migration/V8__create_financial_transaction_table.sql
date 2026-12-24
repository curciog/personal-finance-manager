CREATE TABLE financial_transaction (
                        id               UUID          PRIMARY KEY,
                        user_id          UUID          NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
                        account_id       UUID          NOT NULL,
                        category_id      UUID          NOT NULL,
                        type             VARCHAR(10)   NOT NULL CONSTRAINT ck_financial_transaction_type CHECK (type IN ('INCOME', 'EXPENSE')),
                        description      VARCHAR(150)  NOT NULL CONSTRAINT ck_financial_transaction_description CHECK (description ~ '\S'),
                        amount           NUMERIC(19,2) NOT NULL CONSTRAINT ck_financial_transaction_amount CHECK (amount > 0 AND amount <> 'NaN'),
                        transaction_date DATE          NOT NULL,
                        notes            VARCHAR(500),
                        created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
                        updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
                        version          BIGINT        NOT NULL DEFAULT 0
);
