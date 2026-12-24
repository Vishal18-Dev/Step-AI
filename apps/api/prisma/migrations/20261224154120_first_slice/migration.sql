-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('in_progress', 'completed', 'partially_completed', 'skipped');

-- CreateEnum
CREATE TYPE "ExerciseResult" AS ENUM ('done', 'partly_done', 'skipped');

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercises" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercise_versions" (
    "id" UUID NOT NULL,
    "exercise_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "is_placeholder" BOOLEAN NOT NULL,
    "approved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exercise_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_versions" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "weeks" INTEGER NOT NULL,
    "created_by_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescribed_sessions" (
    "id" UUID NOT NULL,
    "program_version_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "weekdays" INTEGER[],
    "from_week" INTEGER NOT NULL,
    "to_week" INTEGER NOT NULL,

    CONSTRAINT "prescribed_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescribed_exercises" (
    "id" UUID NOT NULL,
    "prescribed_session_id" UUID NOT NULL,
    "exercise_version_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "sets" INTEGER,
    "repetitions" INTEGER,
    "duration_seconds" INTEGER,
    "rest_seconds" INTEGER,
    "intensity" TEXT,

    CONSTRAINT "prescribed_exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_assignments" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "program_version_id" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "program_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercise_sessions" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "prescribed_session_id" UUID NOT NULL,
    "scheduled_on" DATE NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'in_progress',
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "start_received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(3),
    "submit_received_at" TIMESTAMPTZ(3),

    CONSTRAINT "exercise_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercise_records" (
    "id" UUID NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "session_id" UUID NOT NULL,
    "prescribed_exercise_id" UUID NOT NULL,
    "result" "ExerciseResult" NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exercise_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitations_code_hash_key" ON "invitations"("code_hash");

-- CreateIndex
CREATE INDEX "invitations_patient_id_created_at_idx" ON "invitations"("patient_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_versions_exercise_id_version_number_key" ON "exercise_versions"("exercise_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "programs_patient_id_key" ON "programs"("patient_id");

-- CreateIndex
CREATE UNIQUE INDEX "program_versions_program_id_version_number_key" ON "program_versions"("program_id", "version_number");

-- CreateIndex
CREATE INDEX "prescribed_sessions_program_version_id_idx" ON "prescribed_sessions"("program_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "prescribed_exercises_prescribed_session_id_position_key" ON "prescribed_exercises"("prescribed_session_id", "position");

-- CreateIndex
CREATE INDEX "program_assignments_patient_id_program_version_id_idx" ON "program_assignments"("patient_id", "program_version_id");

-- CreateIndex
CREATE INDEX "exercise_sessions_patient_id_scheduled_on_idx" ON "exercise_sessions"("patient_id", "scheduled_on");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_sessions_patient_id_prescribed_session_id_schedule_key" ON "exercise_sessions"("patient_id", "prescribed_session_id", "scheduled_on");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_records_sequence_key" ON "exercise_records"("sequence");

-- CreateIndex
CREATE INDEX "exercise_records_session_id_prescribed_exercise_id_idx" ON "exercise_records"("session_id", "prescribed_exercise_id");

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_versions" ADD CONSTRAINT "exercise_versions_exercise_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "exercises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescribed_sessions" ADD CONSTRAINT "prescribed_sessions_program_version_id_fkey" FOREIGN KEY ("program_version_id") REFERENCES "program_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescribed_exercises" ADD CONSTRAINT "prescribed_exercises_prescribed_session_id_fkey" FOREIGN KEY ("prescribed_session_id") REFERENCES "prescribed_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescribed_exercises" ADD CONSTRAINT "prescribed_exercises_exercise_version_id_fkey" FOREIGN KEY ("exercise_version_id") REFERENCES "exercise_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_assignments" ADD CONSTRAINT "program_assignments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_assignments" ADD CONSTRAINT "program_assignments_program_version_id_fkey" FOREIGN KEY ("program_version_id") REFERENCES "program_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_sessions" ADD CONSTRAINT "exercise_sessions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_sessions" ADD CONSTRAINT "exercise_sessions_prescribed_session_id_fkey" FOREIGN KEY ("prescribed_session_id") REFERENCES "prescribed_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_records" ADD CONSTRAINT "exercise_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "exercise_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_records" ADD CONSTRAINT "exercise_records_prescribed_exercise_id_fkey" FOREIGN KEY ("prescribed_exercise_id") REFERENCES "prescribed_exercises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma's schema language cannot express -----------------------------

CREATE UNIQUE INDEX "invitations_one_open" ON "invitations" ("patient_id") WHERE "used_at" IS NULL AND "revoked_at" IS NULL;
CREATE UNIQUE INDEX "program_assignments_one_open" ON "program_assignments" ("patient_id") WHERE "ended_at" IS NULL;

ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_weeks" CHECK ("weeks" BETWEEN 1 AND 52);
ALTER TABLE "prescribed_sessions"
  ADD CONSTRAINT "prescribed_sessions_weekdays" CHECK (cardinality("weekdays") > 0 AND "weekdays" <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
  ADD CONSTRAINT "prescribed_sessions_weeks" CHECK ("from_week" >= 1 AND "to_week" >= "from_week");
ALTER TABLE "exercise_sessions" ADD CONSTRAINT "exercise_sessions_submitted"
  CHECK (("status" = 'in_progress') = ("submitted_at" IS NULL) AND ("submitted_at" IS NULL) = ("submit_received_at" IS NULL));

-- Published prescriptions, approved exercises and submitted sessions never change.
CREATE FUNCTION "reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is locked and cannot be changed', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "program_versions_locked" BEFORE UPDATE OR DELETE ON "program_versions"
  FOR EACH ROW WHEN (OLD."published_at" IS NOT NULL) EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "exercise_versions_locked" BEFORE UPDATE OR DELETE ON "exercise_versions"
  FOR EACH ROW WHEN (OLD."approved_at" IS NOT NULL) EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "exercise_sessions_locked" BEFORE UPDATE OR DELETE ON "exercise_sessions"
  FOR EACH ROW WHEN (OLD."submitted_at" IS NOT NULL) EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "exercise_records_append_only" BEFORE UPDATE OR DELETE ON "exercise_records"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();

-- The parts of a published version are locked with it, and nothing can be added to them.
CREATE FUNCTION "reject_change_to_published_session"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "program_versions" v
    WHERE v."published_at" IS NOT NULL
      AND ((TG_OP <> 'INSERT' AND v."id" = OLD."program_version_id") OR (TG_OP <> 'DELETE' AND v."id" = NEW."program_version_id"))
  ) THEN
    RAISE EXCEPTION 'prescribed_sessions is locked and cannot be changed';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER "prescribed_sessions_locked" BEFORE INSERT OR UPDATE OR DELETE ON "prescribed_sessions"
  FOR EACH ROW EXECUTE FUNCTION "reject_change_to_published_session"();

CREATE FUNCTION "reject_change_to_published_exercise"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "prescribed_sessions" s JOIN "program_versions" v ON v."id" = s."program_version_id"
    WHERE v."published_at" IS NOT NULL
      AND ((TG_OP <> 'INSERT' AND s."id" = OLD."prescribed_session_id") OR (TG_OP <> 'DELETE' AND s."id" = NEW."prescribed_session_id"))
  ) THEN
    RAISE EXCEPTION 'prescribed_exercises is locked and cannot be changed';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER "prescribed_exercises_locked" BEFORE INSERT OR UPDATE OR DELETE ON "prescribed_exercises"
  FOR EACH ROW EXECUTE FUNCTION "reject_change_to_published_exercise"();
