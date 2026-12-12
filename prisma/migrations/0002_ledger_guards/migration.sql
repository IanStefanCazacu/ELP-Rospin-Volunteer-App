-- Module 6 guards that Prisma's schema language cannot express.

-- One real activity earns points once, even under a different idempotency key (plan §6 inv. 5).
CREATE UNIQUE INDEX "PointTransaction_positive_activity_key"
  ON "PointTransaction" ("userId", "source", "sourceId") WHERE "points" > 0;

-- Bounded nonzero integers (plan §6 inv. 1). Keep in sync with MAX_ABS_POINTS in src/contracts.
ALTER TABLE "PointTransaction"
  ADD CONSTRAINT "PointTransaction_points_bounded" CHECK ("points" <> 0 AND abs("points") <= 10000);

ALTER TABLE "PointRule"
  ADD CONSTRAINT "PointRule_points_positive" CHECK ("points" > 0 AND "points" <= 10000),
  ADD CONSTRAINT "PointRule_cap_positive" CHECK ("dailyCap" IS NULL OR "dailyCap" > 0),
  ADD CONSTRAINT "PointRule_version_positive" CHECK ("version" >= 1);

ALTER TABLE "Level"
  ADD CONSTRAINT "Level_threshold_nonnegative" CHECK ("threshold" >= 0),
  ADD CONSTRAINT "Level_number_positive" CHECK ("number" >= 1);

ALTER TABLE "Credential"
  ADD CONSTRAINT "Credential_publicId_format" CHECK ("publicId" ~ '^[A-Za-z0-9_-]{22}$');

-- Role uniqueness including the NULL (= all branches) case, PostgreSQL 14 compatible.
CREATE UNIQUE INDEX "UserRole_user_role_global" ON "UserRole" ("userId", "role") WHERE "branch" IS NULL;
CREATE UNIQUE INDEX "UserRole_user_role_branch" ON "UserRole" ("userId", "role", "branch") WHERE "branch" IS NOT NULL;

-- Daily-cap lookups: user + rule + time.
CREATE INDEX "PointTransaction_user_created" ON "PointTransaction" ("userId", "createdAt") WHERE "points" > 0;

-- Append-only records: reject UPDATE, DELETE and TRUNCATE for everyone except a table owner
-- who explicitly disables the trigger (the runtime role is not an owner and also lacks grants).
CREATE OR REPLACE FUNCTION rospin_reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only table %: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['PointTransaction','AuditLog','UserBadge','Credential','AwardMetadata','PointReversal'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION rospin_reject_mutation()', t || '_append_only', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION rospin_reject_mutation()', t || '_no_truncate', t);
  END LOOP;
END $$;
