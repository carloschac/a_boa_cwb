-- CreateEnum
CREATE TYPE "GroupSessionStatus" AS ENUM ('OPEN', 'CLOSED', 'ARCHIVED');

CREATE TABLE "GroupSession" (
    "id" TEXT NOT NULL,
    "hostUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publicToken" TEXT NOT NULL,
    "status" "GroupSessionStatus" NOT NULL DEFAULT 'OPEN',
    "allowGuestVoting" BOOLEAN NOT NULL DEFAULT true,
    "allowVeto" BOOLEAN NOT NULL DEFAULT false,
    "maxVotesPerParticipant" INTEGER NOT NULL DEFAULT 3,
    "selectedOptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    CONSTRAINT "GroupSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GroupSession_vote_limit_check" CHECK ("maxVotesPerParticipant" BETWEEN 1 AND 20)
);

CREATE TABLE "GroupParticipant" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "displayName" TEXT NOT NULL,
    "guestTokenHash" TEXT,
    "isHost" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastInteractionAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupParticipant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GroupParticipant_identity_check" CHECK (
      ("userId" IS NOT NULL AND "guestTokenHash" IS NULL) OR
      ("userId" IS NULL AND "guestTokenHash" IS NOT NULL)
    )
);

CREATE TABLE "GroupOption" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GroupVote" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupVote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GroupVeto" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupVeto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RouletteSpin" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "executedById" TEXT NOT NULL,
    "winningOptionId" TEXT NOT NULL,
    "eligibleOptionIds" JSONB NOT NULL,
    "algorithmVersion" TEXT NOT NULL DEFAULT 'uniform-v1',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RouletteSpin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GroupSession_publicToken_key" ON "GroupSession"("publicToken");
CREATE UNIQUE INDEX "GroupSession_selectedOptionId_key" ON "GroupSession"("selectedOptionId");
CREATE INDEX "GroupSession_hostUserId_status_createdAt_idx" ON "GroupSession"("hostUserId", "status", "createdAt");
CREATE INDEX "GroupSession_status_expiresAt_idx" ON "GroupSession"("status", "expiresAt");
CREATE UNIQUE INDEX "GroupParticipant_guestTokenHash_key" ON "GroupParticipant"("guestTokenHash");
CREATE UNIQUE INDEX "GroupParticipant_sessionId_userId_key" ON "GroupParticipant"("sessionId", "userId");
CREATE INDEX "GroupParticipant_sessionId_createdAt_idx" ON "GroupParticipant"("sessionId", "createdAt");
CREATE UNIQUE INDEX "GroupOption_sessionId_venueId_key" ON "GroupOption"("sessionId", "venueId");
CREATE INDEX "GroupOption_sessionId_active_idx" ON "GroupOption"("sessionId", "active");
CREATE UNIQUE INDEX "GroupVote_participantId_optionId_key" ON "GroupVote"("participantId", "optionId");
CREATE INDEX "GroupVote_optionId_idx" ON "GroupVote"("optionId");
CREATE UNIQUE INDEX "GroupVeto_participantId_optionId_key" ON "GroupVeto"("participantId", "optionId");
CREATE INDEX "GroupVeto_optionId_idx" ON "GroupVeto"("optionId");
CREATE INDEX "RouletteSpin_sessionId_createdAt_idx" ON "RouletteSpin"("sessionId", "createdAt");

ALTER TABLE "GroupSession" ADD CONSTRAINT "GroupSession_hostUserId_fkey" FOREIGN KEY ("hostUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupParticipant" ADD CONSTRAINT "GroupParticipant_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GroupSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupParticipant" ADD CONSTRAINT "GroupParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOption" ADD CONSTRAINT "GroupOption_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GroupSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOption" ADD CONSTRAINT "GroupOption_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupVote" ADD CONSTRAINT "GroupVote_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "GroupParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupVote" ADD CONSTRAINT "GroupVote_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "GroupOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupVeto" ADD CONSTRAINT "GroupVeto_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "GroupParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupVeto" ADD CONSTRAINT "GroupVeto_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "GroupOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RouletteSpin" ADD CONSTRAINT "RouletteSpin_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GroupSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RouletteSpin" ADD CONSTRAINT "RouletteSpin_executedById_fkey" FOREIGN KEY ("executedById") REFERENCES "GroupParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RouletteSpin" ADD CONSTRAINT "RouletteSpin_winningOptionId_fkey" FOREIGN KEY ("winningOptionId") REFERENCES "GroupOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupSession" ADD CONSTRAINT "GroupSession_selectedOptionId_fkey" FOREIGN KEY ("selectedOptionId") REFERENCES "GroupOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
