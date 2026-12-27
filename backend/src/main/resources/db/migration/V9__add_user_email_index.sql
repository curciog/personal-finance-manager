-- The queries search by email itself, which the index on lower(email) does not serve. That one stays:
-- it refuses two accounts whose emails differ only in case
CREATE UNIQUE INDEX idx_app_user_email ON app_user (email);
