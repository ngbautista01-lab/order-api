import { UserBranch } from '../domain/auth.types';

export interface RegisterUserDto {
  name: string;
  lastname: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  role?: string;
  branch?: UserBranch;
}

export interface UpdateUserDto {
  name?: string;
  lastname?: string;
  phone?: string;
  address?: string;
  role?: string;
  branch?: UserBranch;
}

export interface ConfirmUserDto {
  email: string;
  code: string;
}

export interface LoginUserDto {
  email: string;
  password: string;
}

export interface LogoutUserDto {
  refreshToken: string;
}

export interface DeleteUserDto {
  email: string;
}

export interface GetUsersQueryDto {
  role?: string;
  branch?: UserBranch;
}

export interface GetUserByIdDto {
  id: string;
}
