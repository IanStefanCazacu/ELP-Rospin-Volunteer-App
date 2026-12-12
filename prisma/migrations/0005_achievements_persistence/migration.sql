-- CreateTable
CREATE TABLE "AchievementBadge" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameRo" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionRo" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "awardType" TEXT NOT NULL,
    "unlockRequirement" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "builtIn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AchievementBadge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AchievementAward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "badgeId" TEXT NOT NULL,
    "awardSource" TEXT NOT NULL,
    "awardedById" TEXT,
    "reason" TEXT,
    "awardedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "revokedById" TEXT,

    CONSTRAINT "AchievementAward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserLoginDay" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "morning" BOOLEAN NOT NULL DEFAULT false,
    "evening" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UserLoginDay_pkey" PRIMARY KEY ("userId","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "AchievementBadge_code_key" ON "AchievementBadge"("code");

-- CreateIndex
CREATE INDEX "AchievementAward_userId_idx" ON "AchievementAward"("userId");

-- AddForeignKey
ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "AchievementBadge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLoginDay" ADD CONSTRAINT "UserLoginDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most one active (un-revoked) award per user and badge; concurrent auto-awards are idempotent.
CREATE UNIQUE INDEX "AchievementAward_active_unique" ON "AchievementAward"("userId", "badgeId") WHERE "revokedAt" IS NULL;

ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_source_check" CHECK ("awardSource" IN ('automatic', 'manual'));
ALTER TABLE "AchievementBadge" ADD CONSTRAINT "AchievementBadge_awardType_check" CHECK ("awardType" IN ('automatic', 'manual'));
ALTER TABLE "AchievementBadge" ADD CONSTRAINT "AchievementBadge_rarity_check" CHECK ("rarity" IN ('common', 'rare', 'epic', 'legendary'));
