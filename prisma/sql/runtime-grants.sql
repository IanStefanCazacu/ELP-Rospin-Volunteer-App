-- Runtime role privileges. Re-applied after every migration by scripts/db-migrate.ts (idempotent).
-- :runtime_role is substituted by the script with the role parsed from DATABASE_URL.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM :runtime_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM :runtime_role;
GRANT USAGE ON SCHEMA public TO :runtime_role;

-- Append-only / immutable: read + insert only.
GRANT SELECT, INSERT ON "PointTransaction", "AuditLog", "UserBadge", "Credential",
  "AwardMetadata", "PointReversal", "Identity", "UserRole" TO :runtime_role;

-- Reference data the runtime reads; branch/role provisioning uses the owner connection.
GRANT SELECT ON "Badge" TO :runtime_role;

-- Mutable application state.
GRANT SELECT, INSERT ON "User" TO :runtime_role;
GRANT UPDATE ("name", "birthDate") ON "User" TO :runtime_role;
GRANT SELECT, INSERT, UPDATE ON "ProfileSettings" TO :runtime_role;
GRANT SELECT, UPDATE ON "PointRule" TO :runtime_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Level" TO :runtime_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Session", "AccountLinkIntent" TO :runtime_role;

-- Event state: no destructive deletion, historical work and reward evidence retained.
GRANT SELECT, INSERT, UPDATE ON "Event", "EventAssignment", "ImportanceTier", "EventSettings" TO :runtime_role;
GRANT SELECT, INSERT ON "VolunteerTimeEntry", "ManagerBonus", "TimedMultiplier" TO :runtime_role;
GRANT UPDATE ("status", "transactionId", "reviewerId", "reviewedAt", "reviewReason") ON "VolunteerTimeEntry" TO :runtime_role;

-- Space-journey achievements: definitions editable by admins (never deleted); awards are revoked
-- by setting revokedAt, never deleted; login days only ever gain morning/evening flags.
GRANT SELECT, INSERT, UPDATE ON "AchievementBadge" TO :runtime_role;
GRANT SELECT, INSERT ON "AchievementAward" TO :runtime_role;
GRANT UPDATE ("notifiedAt", "revokedAt", "revokedById", "reason", "awardedById", "publicId") ON "AchievementAward" TO :runtime_role;
GRANT SELECT, INSERT ON "UserLoginDay" TO :runtime_role;
GRANT UPDATE ("morning", "evening") ON "UserLoginDay" TO :runtime_role;

-- Manager-created volunteer accounts: contact details (phone) and one-time sign-in codes.
-- Codes are never deleted: a new code revokes the old one.
GRANT SELECT, INSERT ON "VolunteerContact" TO :runtime_role;
GRANT UPDATE ("phone", "updatedAt") ON "VolunteerContact" TO :runtime_role;
-- Encrypted identity/payment details: no DELETE, and the owner/creator columns never change.
GRANT SELECT, INSERT ON "VolunteerPersonalData" TO :runtime_role;
GRANT UPDATE ("cnpIndex", "cnp", "idCard", "address", "iban", "updatedById", "updatedAt") ON "VolunteerPersonalData" TO :runtime_role;
GRANT SELECT, INSERT ON "SignInCode" TO :runtime_role;
GRANT UPDATE ("lastUsedAt", "revokedAt") ON "SignInCode" TO :runtime_role;
