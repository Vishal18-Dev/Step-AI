-- CreateEnum
CREATE TYPE "QuestionReason" AS ENUM ('answered', 'not_understood', 'needs_physio', 'not_helped');

-- CreateEnum
CREATE TYPE "FollowUpKind" AS ENUM ('message', 'spoke');

-- CreateEnum
CREATE TYPE "OutcomeStage" AS ENUM ('start', 'middle', 'end');

-- AlterTable
ALTER TABLE "patient_profiles" ADD COLUMN     "strength_check_on_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "ready_answers" (
    "id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "answer" TEXT,
    "needs_physio" TEXT,
    "source" TEXT,
    "is_placeholder" BOOLEAN NOT NULL,
    "suggested_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMPTZ(3),
    "declined_at" TIMESTAMPTZ(3),
    "decided_by_id" UUID,

    CONSTRAINT "ready_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_questions" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "reason" "QuestionReason" NOT NULL,
    "ready_answer_id" UUID,
    "shown_answer" TEXT,
    "prescribed_exercise_id" UUID,
    "asked_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reply" TEXT,
    "replied_by_id" UUID,
    "replied_at" TIMESTAMPTZ(3),
    "reply_seen_at" TIMESTAMPTZ(3),

    CONSTRAINT "patient_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "clinician_id" UUID NOT NULL,
    "kind" "FollowUpKind" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen_at" TIMESTAMPTZ(3),

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "strength_checks" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "stands" INTEGER NOT NULL,
    "counted" INTEGER NOT NULL,
    "measured_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "strength_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outcome_records" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "stage" "OutcomeStage" NOT NULL,
    "measured_on" DATE NOT NULL,
    "chair_stands" INTEGER,
    "walk_metres" INTEGER,
    "hba1c" DECIMAL(3,1),
    "health_rating" INTEGER,
    "medicine_changed" BOOLEAN NOT NULL DEFAULT false,
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outcome_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "summary_flags" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "clinician_id" UUID NOT NULL,
    "line" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "summary_flags_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patient_questions_patient_id_received_at_idx" ON "patient_questions"("patient_id", "received_at");

-- CreateIndex
CREATE INDEX "follow_ups_patient_id_created_at_idx" ON "follow_ups"("patient_id", "created_at");

-- CreateIndex
CREATE INDEX "strength_checks_patient_id_measured_at_idx" ON "strength_checks"("patient_id", "measured_at");

-- CreateIndex
CREATE INDEX "outcome_records_patient_id_recorded_at_idx" ON "outcome_records"("patient_id", "recorded_at");

-- CreateIndex
CREATE INDEX "summary_flags_patient_id_created_at_idx" ON "summary_flags"("patient_id", "created_at");

-- AddForeignKey
ALTER TABLE "ready_answers" ADD CONSTRAINT "ready_answers_suggested_by_id_fkey" FOREIGN KEY ("suggested_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ready_answers" ADD CONSTRAINT "ready_answers_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_questions" ADD CONSTRAINT "patient_questions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_questions" ADD CONSTRAINT "patient_questions_ready_answer_id_fkey" FOREIGN KEY ("ready_answer_id") REFERENCES "ready_answers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_questions" ADD CONSTRAINT "patient_questions_prescribed_exercise_id_fkey" FOREIGN KEY ("prescribed_exercise_id") REFERENCES "prescribed_exercises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_questions" ADD CONSTRAINT "patient_questions_replied_by_id_fkey" FOREIGN KEY ("replied_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_clinician_id_fkey" FOREIGN KEY ("clinician_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "strength_checks" ADD CONSTRAINT "strength_checks_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outcome_records" ADD CONSTRAINT "outcome_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outcome_records" ADD CONSTRAINT "outcome_records_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "summary_flags" ADD CONSTRAINT "summary_flags_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "summary_flags" ADD CONSTRAINT "summary_flags_clinician_id_fkey" FOREIGN KEY ("clinician_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A ready answer either answers or says why a person has to. It is approved or declined, never both.
ALTER TABLE "ready_answers"
  ADD CONSTRAINT "ready_answers_one_kind" CHECK (("answer" IS NULL) <> ("needs_physio" IS NULL)),
  ADD CONSTRAINT "ready_answers_one_decision" CHECK ("approved_at" IS NULL OR "declined_at" IS NULL);
ALTER TABLE "patient_questions"
  ADD CONSTRAINT "patient_questions_whole_reply"
  CHECK (num_nulls("reply", "replied_by_id", "replied_at") IN (0, 3));
ALTER TABLE "strength_checks"
  ADD CONSTRAINT "strength_checks_possible" CHECK ("stands" BETWEEN 0 AND 60 AND "counted" BETWEEN 0 AND 60);
ALTER TABLE "outcome_records"
  ADD CONSTRAINT "outcome_records_not_empty"
  CHECK (num_nonnulls("chair_stands", "walk_metres", "hba1c", "health_rating") > 0);

CREATE TRIGGER "strength_checks_append_only" BEFORE UPDATE OR DELETE ON "strength_checks"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "outcome_records_append_only" BEFORE UPDATE OR DELETE ON "outcome_records"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "summary_flags_append_only" BEFORE UPDATE OR DELETE ON "summary_flags"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
