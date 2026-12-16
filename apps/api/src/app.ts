import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AuthController, apiSettings } from './auth/controller.js';
import { AuthGuard } from './auth/guard.js';
import { OidcFlow } from './auth/oidc.js';
import { AuthService } from './auth/service.js';
import { SessionStore } from './auth/store.js';
import type { Database } from './db.js';
import { resolveLocale } from './i18n.js';
import { ProblemFilter } from './problems.js';
import type { Settings } from './settings.js';
import {
  ImportsController,
  ImportsService,
  ResearchController,
} from './imports.js';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { data: { status: 'ok' } };
  }
}

@Module({})
class ApiModule {}

export async function createApi(
  settings: Settings,
  db: Database,
  oidc: OidcFlow,
) {
  const app = await NestFactory.create(
    {
      module: ApiModule,
      controllers: [
        HealthController,
        AuthController,
        ImportsController,
        ResearchController,
      ],
      providers: [
        AuthGuard,
        { provide: apiSettings, useValue: settings },
        {
          provide: AuthService,
          useValue: new AuthService(settings, new SessionStore(db)),
        },
        { provide: OidcFlow, useValue: oidc },
        { provide: ImportsService, useValue: new ImportsService(db) },
      ],
    },
    {
      logger: settings.NODE_ENV === 'test' ? false : ['log', 'warn', 'error'],
      abortOnError: false,
    },
  );

  app.setGlobalPrefix('api');
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Language', resolveLocale(request));
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.vary('Accept-Language');
    next();
  });
  app.enableCors({
    origin: settings.WEB_ORIGIN.origin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Accept-Language', 'Authorization', 'Content-Type'],
  });
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
