import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { updateLocaleSchema } from '@culturadev/contracts';
import { parseCookie, stringifySetCookie } from 'cookie';
import type { Response } from 'express';
import { resolveLocale } from '../i18n.js';
import { ApiProblem } from '../problems.js';
import type { AuthenticatedRequest } from '../problems.js';
import { callbackPath } from '../settings.js';
import type { Settings } from '../settings.js';
import { AuthGuard, RequireRoles } from './guard.js';
import { OidcFlow, oidcCookieLifetime } from './oidc.js';
import { AuthService } from './service.js';

export const apiSettings = Symbol('apiSettings');
const refreshCookie = 'culturadev_refresh';
const flowCookie = 'culturadev_oidc';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(apiSettings) private readonly settings: Settings,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(OidcFlow) private readonly oidc: OidcFlow,
  ) {}

  @Get('oidc/start')
  async start(@Res() response: Response) {
    const { redirect, transaction } = await this.oidc.start();
    this.setCookie(response, flowCookie, transaction, {
      maxAge: oidcCookieLifetime,
    });
    response.redirect(302, redirect.href);
  }

  @Get('oidc/callback')
  async callback(
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    this.setCookie(response, flowCookie, '', { maxAge: 0 });
    const identity = await this.oidc.finish(
      request.originalUrl,
      parseCookie(request.headers.cookie ?? '')[flowCookie],
    );
    const session = await this.auth.login(identity.issuer, identity.subject);
    this.setCookie(response, refreshCookie, session.refresh, {
      expires: session.expires,
    });
    response.redirect(
      303,
      new URL('/auth/callback', this.settings.WEB_ORIGIN).href,
    );
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertOrigin(request);
    const {
      response: payload,
      refresh,
      expires,
    } = await this.auth.refresh(
      parseCookie(request.headers.cookie ?? '')[refreshCookie],
    );
    this.setCookie(response, refreshCookie, refresh, { expires });
    return payload;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertOrigin(request);
    await this.auth.logout(
      parseCookie(request.headers.cookie ?? '')[refreshCookie],
    );
    this.setCookie(response, refreshCookie, '', { maxAge: 0 });
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader(
      'Content-Language',
      resolveLocale(request, request.auth?.locale),
    );
    return { data: request.auth };
  }

  @Patch('me/locale')
  @UseGuards(AuthGuard)
  async locale(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { locale } = updateLocaleSchema.parse(body);
    const user = await this.auth.sessions.setLocale(request.auth!.id, locale);
    if (!user) throw new ApiProblem('auth_required', 401);
    response.setHeader('Content-Language', resolveLocale(request, user.locale));
    return { data: user };
  }

  @Get('admin/access')
  @UseGuards(AuthGuard)
  @RequireRoles('admin')
  admin(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader(
      'Content-Language',
      resolveLocale(request, request.auth?.locale),
    );
    return { data: { allowed: true } };
  }

  private assertOrigin(request: AuthenticatedRequest) {
    if (request.get('origin') !== this.settings.WEB_ORIGIN.origin) {
      throw new ApiProblem('invalid_origin', 403);
    }
  }

  private setCookie(
    response: Response,
    name: string,
    value: string,
    lifetime: { expires: Date } | { maxAge: number },
  ) {
    response.append(
      'Set-Cookie',
      stringifySetCookie({
        name,
        value,
        path: name === flowCookie ? callbackPath : '/api/auth',
        httpOnly: true,
        secure: this.settings.secureCookies,
        sameSite: 'lax',
        ...lifetime,
      }),
    );
  }
}
