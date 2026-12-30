import { randomUUID } from 'node:crypto';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AccountCodesService } from './accounts/account-codes.service.js';
import { AccountsController } from './accounts/accounts.controller.js';
import { TeamController } from './accounts/team.controller.js';
import { AccessModule } from './access/access.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CliniciansController } from './clinicians/clinicians.controller.js';
import { DiscomfortController } from './discomfort/discomfort.controller.js';
import { ErrorFilter } from './common/error.filter.js';
import { ConfigModule } from './config/config.module.js';
import type { Env } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { ExercisesController } from './exercises/exercises.controller.js';
import { ExercisesService } from './exercises/exercises.service.js';
import { FollowUpsController } from './follow-ups/follow-ups.controller.js';
import { TodayListController } from './follow-ups/today-list.controller.js';
import { HealthController } from './health/health.controller.js';
import { InvitationsController } from './invitations/invitations.controller.js';
import { InvitationsService } from './invitations/invitations.service.js';
import { MeController } from './me/me.controller.js';
import { MediaStorage } from './media/media-storage.js';
import { MediaController } from './media/media.controller.js';
import { OnboardingController } from './onboarding/onboarding.controller.js';
import { OutcomesController } from './outcomes/outcomes.controller.js';
import { StrengthChecksController } from './outcomes/strength-checks.controller.js';
import { PatientsModule } from './patients/patients.module.js';
import { ProgramsController } from './programs/programs.controller.js';
import { ProgramsService } from './programs/programs.service.js';
import { QuestionsController, WaitingQuestionsController } from './questions/questions.controller.js';
import { ReadyAnswersController } from './questions/ready-answers.controller.js';
import { AdherenceController } from './sessions/adherence.controller.js';
import { AdherenceService } from './sessions/adherence.service.js';
import { DayPlans } from './sessions/day-plans.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { SessionsService } from './sessions/sessions.service.js';
import { VisitSummaryController } from './visits/visit-summary.controller.js';
import { WordingController } from './wording/wording.controller.js';

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env),
        LoggerModule.forRoot({
          pinoHttp: {
            level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
            genReqId: () => randomUUID(),
            // Headers, bodies and query strings can hold credentials or patient data, so none are logged.
            serializers: {
              req: (req: { id: string; method: string; url: string }) => ({
                id: req.id,
                method: req.method,
                path: req.url.split('?')[0],
              }),
              res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
            },
          },
        }),
        DatabaseModule,
        AuditModule,
        AuthModule,
        AccessModule,
        PatientsModule,
      ],
      controllers: [
        HealthController,
        MeController,
        CliniciansController,
        InvitationsController,
        AccountsController,
        TeamController,
        ExercisesController,
        MediaController,
        ProgramsController,
        SessionsController,
        AdherenceController,
        OnboardingController,
        DiscomfortController,
        WordingController,
        QuestionsController,
        WaitingQuestionsController,
        ReadyAnswersController,
        TodayListController,
        FollowUpsController,
        StrengthChecksController,
        OutcomesController,
        VisitSummaryController,
      ],
      providers: [
        { provide: APP_FILTER, useClass: ErrorFilter },
        InvitationsService,
        AccountCodesService,
        MediaStorage,
        ExercisesService,
        ProgramsService,
        SessionsService,
        DayPlans,
        AdherenceService,
      ],
    };
  }
}
