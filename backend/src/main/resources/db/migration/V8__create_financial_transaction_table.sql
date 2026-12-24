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
                        version          BIGINT        NOT NULL DEFAULT 0,
                        CONSTRAINT fk_financial_transaction_account FOREIGN KEY (account_id, user_id)
                            REFERENCES account (id, user_id),
                        CONSTRAINT fk_financial_transaction_category FOREIGN KEY (category_id, user_id, type)
                            REFERENCES category (id, user_id, type)
);

CREATE INDEX idx_financial_transaction_user_date ON financial_transaction (user_id, transaction_date DESC, id);
CREATE INDEX idx_financial_transaction_user_account ON financial_transaction (user_id, account_id);
CREATE INDEX idx_financial_transaction_user_category_date ON financial_transaction (user_id, category_id, transaction_date);
