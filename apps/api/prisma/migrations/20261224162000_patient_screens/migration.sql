-- CreateEnum
CREATE TYPE "PrescribedKind" AS ENUM ('session', 'snack');

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('easy', 'manageable', 'hard');

-- DropIndex
DROP INDEX "exercise_sessions_patient_id_prescribed_session_id_schedule_key";

-- AlterTable
ALTER TABLE "exercise_sessions" ADD COLUMN     "comment" TEXT,
ADD COLUMN     "difficulty" "Difficulty",
ADD COLUMN     "occurrence" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "prescribed_sessions" ADD COLUMN     "kind" "PrescribedKind" NOT NULL DEFAULT 'session',
ADD COLUMN     "times_per_day" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "discomfort_reports" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "session_id" UUID,
    "options" TEXT[],
    "comment" TEXT,
    "reported_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discomfort_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_acceptances" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "privacy_acceptances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discomfort_reports_patient_id_received_at_idx" ON "discomfort_reports"("patient_id", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "privacy_acceptances_patient_id_version_key" ON "privacy_acceptances"("patient_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_sessions_patient_id_prescribed_session_id_schedule_key" ON "exercise_sessions"("patient_id", "prescribed_session_id", "scheduled_on", "occurrence");

-- AddForeignKey
ALTER TABLE "discomfort_reports" ADD CONSTRAINT "discomfort_reports_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discomfort_reports" ADD CONSTRAINT "discomfort_reports_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "exercise_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_acceptances" ADD CONSTRAINT "privacy_acceptances_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "prescribed_sessions" ADD CONSTRAINT "prescribed_sessions_times_per_day"
  CHECK ("times_per_day" BETWEEN 1 AND 12 AND ("kind" = 'snack' OR "times_per_day" = 1));
ALTER TABLE "exercise_sessions" ADD CONSTRAINT "exercise_sessions_occurrence" CHECK ("occurrence" >= 1);

-- What a patient reported or accepted is never edited.
CREATE TRIGGER "discomfort_reports_append_only" BEFORE UPDATE OR DELETE ON "discomfort_reports"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "privacy_acceptances_append_only" BEFORE UPDATE OR DELETE ON "privacy_acceptances"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
