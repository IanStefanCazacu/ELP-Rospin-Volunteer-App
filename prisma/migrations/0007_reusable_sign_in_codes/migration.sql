-- Sign-in codes become the volunteer's reusable personal code (valid until a new one is issued).
ALTER TABLE "SignInCode" DROP CONSTRAINT "SignInCode_state_check";
ALTER TABLE "SignInCode" DROP CONSTRAINT "SignInCode_expiry_check";
ALTER TABLE "SignInCode" ALTER COLUMN "expiresAt" DROP NOT NULL;
ALTER TABLE "SignInCode" RENAME COLUMN "consumedAt" TO "lastUsedAt";
ALTER TABLE "SignInCode" ADD CONSTRAINT "SignInCode_expiry_check" CHECK ("expiresAt" IS NULL OR "expiresAt" > "createdAt");
