import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import {
  problemDetailsMediaType,
  problemDetailsSchema,
} from '@culturadev/contracts';
import type { SessionUser } from '@culturadev/contracts';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { invalidFieldMessage, resolveLocale, statusTitle } from './i18n.js';

export type AuthenticatedRequest = Request & { auth?: SessionUser };

export class ApiProblem extends HttpException {
  constructor(
    readonly code: string,
    status: number,
    readonly fields?: { path: string; code: string }[],
  ) {
    super(code, status);
  }
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();
    const locale = resolveLocale(request, request.auth?.locale);
    const validation = error instanceof ZodError;
    const status = validation
      ? 422
      : error instanceof HttpException
        ? error.getStatus()
        : 500;
    const code =
      error instanceof ApiProblem
        ? error.code
        : validation
          ? 'validation'
          : undefined;
    const fields = validation
      ? error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          code: issue.code,
        }))
      : error instanceof ApiProblem
        ? error.fields
        : undefined;

    const problem = problemDetailsSchema.parse({
      title: statusTitle(status, locale),
      status,
      ...(code ? { type: `urn:culturadev:problem:${code}` } : {}),
      ...(fields
        ? {
            errors: fields.map((issue) => ({
              ...issue,
              message: invalidFieldMessage(locale, issue.code),
            })),
          }
        : {}),
    });

    if (status >= 500) this.logger.error('An API request failed.');
    if (code === 'auth_required')
      response.setHeader('WWW-Authenticate', 'Bearer');
    response.setHeader('Content-Language', locale);
    response.status(status).type(problemDetailsMediaType).json(problem);
  }
}
