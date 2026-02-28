import { randomUUID } from 'crypto';
import { UserEntity } from '../domain/user.entity';
import { assertCanCreateRole, mapUserBranchInput, mapUserRoleInput, mapUserRoleOrDefault } from '../domain/auth.rules';
import { AuthPort, AuthTokens, AuthUserView } from '../ports/identity.port';
import {
  ConfirmUserDto,
  DeleteUserDto,
  GetUserByIdDto,
  GetUsersQueryDto,
  LoginUserDto,
  LogoutUserDto,
  RegisterUserDto,
  UpdateUserDto,
} from './dtos';
import { UserBranch, UserBranchEnum } from '../domain/auth.types';
import { forbidden, notFound } from '../../../shared/http/app-error';

const MANAGER_SCOPED_ROLES = new Set(['MANAGER', 'EMPLOYEE', 'CUSTOMER']);

function assertCanReadUsers(actorRole: string): 'ADMIN' | 'MANAGER' {
  const role = mapUserRoleInput(actorRole);
  if (role !== 'ADMIN' && role !== 'MANAGER') {
    forbidden('Only ADMIN or MANAGER can read users');
  }
  return role;
}

function ensureManagerBranchScope(
  actorBranch?: string,
  requestedBranch?: UserBranch
): UserBranch {
  const normalizedActorBranch = actorBranch?.trim().toUpperCase() as UserBranch | undefined;
  const branch = normalizedActorBranch ?? UserBranchEnum.ALL;

  if (branch === UserBranchEnum.ALL) {
    if (requestedBranch === UserBranchEnum.ALL) {
      forbidden('MANAGER cannot query ALL branch');
    }
    return requestedBranch ?? UserBranchEnum.ALL;
  }

  if (requestedBranch && requestedBranch !== branch) {
    forbidden('MANAGER can only query users from the same branch');
  }

    return branch as UserBranch;
}

export class AuthService {
  constructor(private readonly authRepository: AuthPort) {}

  async register(dto: RegisterUserDto, creatorRoleInput?: string) {
    const now = new Date();
    let role = mapUserRoleOrDefault(dto.role, 'CUSTOMER');

    if (!creatorRoleInput) {
      if (role !== 'CUSTOMER') {
        throw new Error('Public register can only create CUSTOMER users');
      }
      role = 'CUSTOMER';
    } else {
      const creatorRole = mapUserRoleInput(creatorRoleInput);
      assertCanCreateRole(creatorRole, role);
    }

    const branch = mapUserBranchInput(role, dto.branch);

    const user = new UserEntity(
      randomUUID(),
      dto.name,
      dto.lastname,
      dto.email,
      dto.phone,
      dto.address,
      role,
      branch,
      'ACTIVE',
      now,
      now
    );

    return this.authRepository.create(user, dto.password);
  }

  async confirm(dto: ConfirmUserDto): Promise<void> {
    await this.authRepository.confirm(dto.email, dto.code);
  }

  async login(dto: LoginUserDto): Promise<AuthTokens> {
    return this.authRepository.login(dto.email, dto.password);
  }

  async logout(dto: LogoutUserDto): Promise<void> {
    await this.authRepository.logout(dto.refreshToken);
  }

  async updateUser(dto: UpdateUserDto, actorRoleInput: string, accessToken: string): Promise<void> {
    const actorRole = mapUserRoleInput(actorRoleInput);
    const targetRole = mapUserRoleOrDefault(dto.role, 'CUSTOMER');
    const targetBranch = mapUserBranchInput(targetRole, dto.branch);

    if (dto.role) {
      assertCanCreateRole(actorRole, targetRole);
    }

    await this.authRepository.update(accessToken, {
      name: dto.name,
      lastname: dto.lastname,
      phone: dto.phone,
      address: dto.address,
      role: targetRole,
      branch: targetBranch,
    });
  }

  async deleteUser(dto: DeleteUserDto, actorRoleInput: string, actorUserId: string): Promise<void> {
    const actorRole = mapUserRoleInput(actorRoleInput);
    const actorUser = await this.authRepository.getUserById(actorUserId);
    const targetUser = await this.authRepository.getUserById(dto.email);

    if (!targetUser?.role) {
      notFound('User not found');
    }

    const isSelfDelete =
      !!actorUser &&
      (
        (actorUser.id && actorUser.id === targetUser.id) ||
        (actorUser.email && actorUser.email === targetUser.email)
      );

    if (!isSelfDelete) {
      assertCanCreateRole(actorRole, targetUser.role);
    }

    await this.authRepository.delete(dto.email);
  }

  async getUsers(filters: GetUsersQueryDto, actorRoleInput: string, actorBranch?: string): Promise<AuthUserView[]> {
    const actorRole = assertCanReadUsers(actorRoleInput);
    let roleFilter = filters.role ? mapUserRoleInput(filters.role) : undefined;
    let branchFilter = filters.branch;

    if (actorRole === 'MANAGER') {
      branchFilter = ensureManagerBranchScope(actorBranch, branchFilter);
      if (roleFilter === 'ADMIN') {
        forbidden('MANAGER cannot query ADMIN users');
      }
    }

    const users = await this.authRepository.getUsers({
      role: roleFilter,
      branch: branchFilter,
    });

    if (actorRole === 'MANAGER') {
      return users.filter((user) => {
        const sameBranch = user.branch === branchFilter;
        const allowedRole = !!user.role && MANAGER_SCOPED_ROLES.has(user.role);
        return sameBranch && allowedRole;
      });
    }

    return users;
  }

  async getUserById(dto: GetUserByIdDto, actorRoleInput: string, actorBranch?: string): Promise<AuthUserView> {
    const actorRole = assertCanReadUsers(actorRoleInput);
    const user = await this.authRepository.getUserById(dto.id);

    if (!user) {
      notFound('User not found');
    }

    if (actorRole === 'MANAGER') {
      const branch = ensureManagerBranchScope(actorBranch);
      if (!user.role || !MANAGER_SCOPED_ROLES.has(user.role)) {
        forbidden('Forbidden');
      }
      if (user.branch !== branch) {
        forbidden('Forbidden');
      }
    }

    return user;
  }
}
