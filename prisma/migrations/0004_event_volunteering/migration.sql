-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'EVENT_MANAGER';

-- AlterTable
ALTER TABLE "PointRule" ADD COLUMN     "pricingMode" TEXT NOT NULL DEFAULT 'FIXED';

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "branch" "Branch",
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportanceTier" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "labelRo" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "multiplierBps" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ImportanceTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventSettings" (
    "id" TEXT NOT NULL DEFAULT 'events',
    "pointsPerHour" INTEGER NOT NULL DEFAULT 60,
    "maxBonusPoints" INTEGER NOT NULL DEFAULT 200,
    "managerDailyBonusCap" INTEGER NOT NULL DEFAULT 1000,
    "maxMultiplierBps" INTEGER NOT NULL DEFAULT 30000,
    "maxMultiplierHours" INTEGER NOT NULL DEFAULT 24,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EventSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventAssignment" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tierId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VolunteerTimeEntry" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "minutes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "pointsPerHour" INTEGER NOT NULL,
    "importanceBps" INTEGER NOT NULL,
    "pricingSnapshot" JSONB NOT NULL,
    "points" INTEGER NOT NULL,
    "transactionId" TEXT,
    "reviewerId" TEXT,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewReason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VolunteerTimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagerBonus" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagerBonus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimedMultiplier" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "multiplierBps" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimedMultiplier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_managerId_startsAt_endsAt_idx" ON "Event"("managerId", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ImportanceTier_code_key" ON "ImportanceTier"("code");

-- CreateIndex
CREATE INDEX "EventAssignment_userId_idx" ON "EventAssignment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventAssignment_eventId_userId_key" ON "EventAssignment"("eventId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "VolunteerTimeEntry_requestId_key" ON "VolunteerTimeEntry"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "VolunteerTimeEntry_transactionId_key" ON "VolunteerTimeEntry"("transactionId");

-- CreateIndex
CREATE INDEX "VolunteerTimeEntry_assignmentId_startsAt_endsAt_idx" ON "VolunteerTimeEntry"("assignmentId", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ManagerBonus_requestId_key" ON "ManagerBonus"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "ManagerBonus_transactionId_key" ON "ManagerBonus"("transactionId");

-- CreateIndex
CREATE INDEX "ManagerBonus_managerId_createdAt_idx" ON "ManagerBonus"("managerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TimedMultiplier_requestId_key" ON "TimedMultiplier"("requestId");

-- CreateIndex
CREATE INDEX "TimedMultiplier_assignmentId_startsAt_endsAt_idx" ON "TimedMultiplier"("assignmentId", "startsAt", "endsAt");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAssignment" ADD CONSTRAINT "EventAssignment_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAssignment" ADD CONSTRAINT "EventAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAssignment" ADD CONSTRAINT "EventAssignment_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "ImportanceTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerTimeEntry" ADD CONSTRAINT "VolunteerTimeEntry_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "EventAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerTimeEntry" ADD CONSTRAINT "VolunteerTimeEntry_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PointTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerTimeEntry" ADD CONSTRAINT "VolunteerTimeEntry_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagerBonus" ADD CONSTRAINT "ManagerBonus_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "EventAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagerBonus" ADD CONSTRAINT "ManagerBonus_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagerBonus" ADD CONSTRAINT "ManagerBonus_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PointTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimedMultiplier" ADD CONSTRAINT "TimedMultiplier_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "EventAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimedMultiplier" ADD CONSTRAINT "TimedMultiplier_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Policy bounds supplement the server's scoped and transactional checks.
ALTER TABLE "PointRule" ADD CONSTRAINT "PointRule_pricing_mode" CHECK ("pricingMode" IN ('FIXED','HOURLY','MANUAL'));
ALTER TABLE "Event" ADD CONSTRAINT "Event_valid_interval" CHECK ("endsAt" > "startsAt"),
  ADD CONSTRAINT "Event_valid_status" CHECK ("status" IN ('SCHEDULED','COMPLETED','CANCELLED'));
ALTER TABLE "ImportanceTier" ADD CONSTRAINT "ImportanceTier_weight_bounds" CHECK ("multiplierBps" BETWEEN 1000 AND 30000),
  ADD CONSTRAINT "ImportanceTier_version_positive" CHECK ("version" > 0);
ALTER TABLE "EventSettings" ADD CONSTRAINT "EventSettings_singleton" CHECK ("id" = 'events'),
  ADD CONSTRAINT "EventSettings_bounds" CHECK ("pointsPerHour" BETWEEN 1 AND 60 AND "maxBonusPoints" BETWEEN 1 AND 10000
    AND "managerDailyBonusCap" BETWEEN 1 AND 100000 AND "maxMultiplierBps" BETWEEN 10001 AND 30000
    AND "maxMultiplierHours" BETWEEN 1 AND 24);
ALTER TABLE "VolunteerTimeEntry" ADD CONSTRAINT "TimeEntry_valid_work" CHECK (
  "endsAt" > "startsAt" AND "minutes" BETWEEN 1 AND 960 AND "points" BETWEEN 0 AND 10000
  AND "pointsPerHour" BETWEEN 1 AND 60 AND "importanceBps" BETWEEN 1000 AND 30000
  AND "endsAt" - "startsAt" = "minutes" * INTERVAL '1 minute'),
  ADD CONSTRAINT "TimeEntry_valid_status" CHECK ("status" IN ('PENDING','APPROVED','REJECTED')),
  ADD CONSTRAINT "TimeEntry_review_state" CHECK (
    ("status" = 'PENDING' AND "reviewerId" IS NULL AND "reviewedAt" IS NULL AND "transactionId" IS NULL)
    OR ("status" = 'REJECTED' AND "reviewerId" IS NOT NULL AND "reviewedAt" IS NOT NULL AND "transactionId" IS NULL)
    OR ("status" = 'APPROVED' AND "reviewerId" IS NOT NULL AND "reviewedAt" IS NOT NULL
      AND (("points" > 0 AND "transactionId" IS NOT NULL) OR ("points" = 0 AND "transactionId" IS NULL))));
ALTER TABLE "ManagerBonus" ADD CONSTRAINT "ManagerBonus_bounds" CHECK ("points" BETWEEN 1 AND 10000 AND length(trim("reason")) BETWEEN 3 AND 500);
ALTER TABLE "TimedMultiplier" ADD CONSTRAINT "TimedMultiplier_bounds" CHECK (
  "endsAt" > "startsAt" AND "endsAt" - "startsAt" <= INTERVAL '24 hours'
  AND "multiplierBps" BETWEEN 10001 AND 30000 AND length(trim("reason")) BETWEEN 3 AND 500);

CREATE TRIGGER "ManagerBonus_append_only" BEFORE UPDATE OR DELETE ON "ManagerBonus"
  FOR EACH ROW EXECUTE FUNCTION rospin_reject_mutation();
CREATE TRIGGER "TimedMultiplier_append_only" BEFORE UPDATE OR DELETE ON "TimedMultiplier"
  FOR EACH ROW EXECUTE FUNCTION rospin_reject_mutation();

-- Submitted work/pricing evidence cannot be edited or reviewed a second time.
CREATE FUNCTION rospin_guard_time_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD."status" <> 'PENDING' THEN
    RAISE EXCEPTION 'work evidence is immutable after review' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF (to_jsonb(OLD) - ARRAY['status','transactionId','reviewerId','reviewedAt','reviewReason'])
    IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['status','transactionId','reviewerId','reviewedAt','reviewReason']) THEN
    RAISE EXCEPTION 'submitted time/pricing evidence is immutable' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "VolunteerTimeEntry_review_only" BEFORE UPDATE OR DELETE ON "VolunteerTimeEntry"
  FOR EACH ROW EXECUTE FUNCTION rospin_guard_time_review();

INSERT INTO "EventSettings" ("id", "updatedAt") VALUES ('events', CURRENT_TIMESTAMP);
INSERT INTO "ImportanceTier" ("id","code","labelRo","labelEn","multiplierBps") VALUES
  ('tier_standard','standard','Standard','Standard',10000),
  ('tier_important','important','Important','Important',15000),
  ('tier_critical','critical','Esențial','Critical',20000);
INSERT INTO "PointRule" ("id","code","source","points","pricingMode","labelRo","labelEn","updatedAt") VALUES
  ('rule_volunteering.hourly','volunteering.hourly','volunteering',60,'HOURLY','Ore de voluntariat aprobate','Approved volunteer hours',CURRENT_TIMESTAMP),
  ('rule_volunteering.bonus','volunteering.bonus','volunteering',1,'MANUAL','Bonus de la manager','Manager bonus',CURRENT_TIMESTAMP);

-- New progression affects current level only; Credential issuance snapshots stay untouched.
INSERT INTO "Level" ("id","number","labelRo","labelEn","threshold","credentialMilestone")
SELECT 'level_' || n, n,
  CASE n WHEN 1 THEN 'Cadet' WHEN 2 THEN 'Explorator' WHEN 3 THEN 'Navigator' ELSE 'Nivel ' || n END,
  CASE n WHEN 1 THEN 'Cadet' WHEN 2 THEN 'Explorer' WHEN 3 THEN 'Navigator' ELSE 'Level ' || n END,
  (100 * (n - 1) + 25 * (n - 1) * (n - 2) / 2),
  n IN (2,5,10,20,50,100)
FROM generate_series(1,100) n
ON CONFLICT ("number") DO UPDATE SET "threshold" = EXCLUDED."threshold",
  "credentialMilestone" = EXCLUDED."credentialMilestone";
