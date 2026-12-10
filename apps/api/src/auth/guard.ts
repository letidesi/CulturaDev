import { Inject, Injectable, SetMetadata } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthRole } from '@culturadev/contracts';
import { ApiProblem } from '../problems.js';
import type { AuthenticatedRequest } from '../problems.js';
import { AuthService } from './service.js';

const rolesKey = Symbol('roles');
export const RequireRoles = (...roles: AuthRole[]) =>
  SetMetadata(rolesKey, roles);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.auth.authenticate(request.get('authorization'));
    request.auth = user;
    const roles = this.reflector.getAllAndOverride<AuthRole[] | undefined>(
      rolesKey,
      [context.getHandler(), context.getClass()],
    );
    if (roles && !roles.includes(user.role))
      throw new ApiProblem('forbidden', 403);
    return true;
  }
}
