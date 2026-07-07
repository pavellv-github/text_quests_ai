-- CreateTable
CREATE TABLE "QuestSession" (
    "id" TEXT NOT NULL,
    "heroName" TEXT NOT NULL,
    "genre" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "totalSteps" INTEGER NOT NULL,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL DEFAULT '',
    "gameState" JSONB NOT NULL,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestStep" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "sceneText" TEXT NOT NULL,
    "choiceMade" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestStep_sessionId_stepNumber_idx" ON "QuestStep"("sessionId", "stepNumber");

-- AddForeignKey
ALTER TABLE "QuestStep" ADD CONSTRAINT "QuestStep_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "QuestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
