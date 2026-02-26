import { User } from '../domain/user.entity';
import { UserBranch, UserRole } from '../domain/auth.types';

export interface AuthTokens {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
}

export interface AuthRepository {
  create(user: User, password: string): Promise<User>;
  update(
    accessToken: string,
    updates: {
      name?: string;
      lastname?: string;
      phone?: string;
      address?: string;
      role: UserRole;
      branch: UserBranch;
    }
  ): Promise<void>;
  confirm(email: string, code: string): Promise<void>;
  login(email: string, password: string): Promise<AuthTokens>;
  logout(refreshToken: string): Promise<void>;
}
