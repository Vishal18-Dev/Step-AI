import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './schema';

/** A typed client for the Step AI API, generated from its OpenAPI description. */
export function createApiClient(options: ClientOptions) {
  return createClient<paths>(options);
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type Me = components['schemas']['Me'];
export type Patient = components['schemas']['Patient'];
export type ErrorResponse = components['schemas']['ErrorResponse'];
export type ExerciseChoice = components['schemas']['ExerciseChoice'];
export type Exercise = components['schemas']['Exercise'];
export type ExerciseContent = components['schemas']['ExerciseContent'];
export type ExerciseVersion = components['schemas']['ExerciseVersion'];
export type NewProgramVersion = components['schemas']['NewProgramVersion'];
export type Program = components['schemas']['Program'];
export type PrescribedExercise = components['schemas']['PrescribedExercise'];
export type PerformedSession = components['schemas']['PerformedSession'];
export type Today = components['schemas']['Today'];
export type TodaySession = components['schemas']['TodaySession'];
export type Upcoming = components['schemas']['Upcoming'];
export type ExerciseResult = NonNullable<components['schemas']['PerformedExercise']['result']>;
export type PrescribedSession = components['schemas']['PrescribedSession'];
export type ExerciseMedia = components['schemas']['ExerciseMedia'];
export type Progress = components['schemas']['Progress'];
export type ProgressDay = components['schemas']['ProgressDay'];
export type ProgressItem = components['schemas']['ProgressItem'];
export type Difficulty = NonNullable<components['schemas']['SubmitSession']['difficulty']>;
export type SubmitSession = components['schemas']['SubmitSession'];
export type Wording = components['schemas']['Wording'];
export type Onboarding = components['schemas']['Onboarding'];
export type NewDiscomfortReport = components['schemas']['NewDiscomfortReport'];
export type DiscomfortReport = components['schemas']['DiscomfortReport'];
export type Tally = components['schemas']['Tally'];
export type Adherence = components['schemas']['Adherence'];
export type TeamMember = components['schemas']['TeamMember'];
export type UnderstoodQuestion = components['schemas']['UnderstoodQuestion'];
export type PatientQuestion = components['schemas']['PatientQuestion'];
export type NewPatientQuestion = components['schemas']['NewPatientQuestion'];
export type ReadyAnswer = components['schemas']['ReadyAnswer'];
export type TodayListEntry = components['schemas']['TodayListEntry'];
export type Inbox = components['schemas']['Inbox'];
export type StrengthChecks = components['schemas']['StrengthChecks'];
export type StrengthCheck = components['schemas']['StrengthCheck'];
export type NewStrengthCheck = components['schemas']['NewStrengthCheck'];
export type Outcomes = components['schemas']['Outcomes'];
export type OutcomeRecord = components['schemas']['OutcomeRecord'];
export type NewOutcomeRecord = components['schemas']['NewOutcomeRecord'];
export type VisitSummary = components['schemas']['VisitSummary'];
export type VisitSummaryLine = components['schemas']['VisitSummaryLine'];
