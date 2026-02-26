import { randomUUID } from 'crypto';
import { UserEntity } from '../domain/user.entity';
import { assertCanCreateRole, mapUserBranchInput, mapUserRoleInput, mapUserRoleOrDefault } from '../domain/auth.rules';
import { AuthRepository, AuthTokens } from '../ports/identity.port';
import { ConfirmUserDto, LoginUserDto, LogoutUserDto, RegisterUserDto, UpdateUserDto } from './dtos';

export class AuthService {
  constructor(private readonly authRepository: AuthRepository) {}

  async register(dto: RegisterUserDto, creatorRoleInput: string) {
    const now = new Date();
    const creatorRole = mapUserRoleInput(creatorRoleInput);
    const role = mapUserRoleOrDefault(dto.role, 'CUSTOMER');
    const branch = mapUserBranchInput(role, dto.branch);
    assertCanCreateRole(creatorRole, role);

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
}
