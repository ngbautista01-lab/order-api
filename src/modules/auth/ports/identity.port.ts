import { User } from '../domain/user.entity';
import { UserBranch, UserRole } from '../domain/auth.types';

export interface AuthTokens {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
}

export interface AuthUserView {
  id: string;
  email?: string;
  name?: string;
  lastname?: string;
  phone?: string;
  address?: string;
  role?: UserRole;
  branch?: UserBranch;
  status?: string;
  enabled?: boolean;
  createdDate?: Date;
  updatedDate?: Date;
}

export interface AuthPort {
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
  delete(email: string): Promise<void>;
  getUsers(filters?: { role?: UserRole; branch?: UserBranch }): Promise<AuthUserView[]>;
  getUserById(id: string): Promise<AuthUserView | null>;
}
