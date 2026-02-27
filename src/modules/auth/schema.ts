import { z } from 'zod';
import { UserBranchEnum } from './domain/auth.types';

export const registerRequestSchema = z.object({
  name: z.string().trim().min(1),
  lastname: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(8),
  phone: z.string().trim().min(1),
  address: z.string().trim().min(1),
  role: z.string().trim().optional(),
  branch: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.nativeEnum(UserBranchEnum))
    .optional(),
});

export const updateUserRequestSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    lastname: z.string().trim().min(1).optional(),
    phone: z.string().trim().min(1).optional(),
    address: z.string().trim().min(1).optional(),
    role: z.string().trim().optional(),
    branch: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(z.nativeEnum(UserBranchEnum))
      .optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.lastname !== undefined ||
      value.phone !== undefined ||
      value.address !== undefined ||
      value.role !== undefined ||
      value.branch !== undefined,
    { message: 'At least one field is required to update user' }
  );

export const confirmRequestSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().min(1),
});

export const loginRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const logoutRequestSchema = z.object({
  refreshToken: z.string().trim().min(1),
});

export const deleteUserRequestSchema = z.object({
  email: z.string().trim().email(),
});

const userRoleSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE', 'CUSTOMER']));

export const getUsersQuerySchema = z.object({
  role: userRoleSchema.optional(),
  branch: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.nativeEnum(UserBranchEnum))
    .optional(),
});

export const getUserByIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;
export type ConfirmRequest = z.infer<typeof confirmRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type LogoutRequest = z.infer<typeof logoutRequestSchema>;
export type DeleteUserRequest = z.infer<typeof deleteUserRequestSchema>;
export type GetUsersQueryRequest = z.infer<typeof getUsersQuerySchema>;
export type GetUserByIdParamRequest = z.infer<typeof getUserByIdParamSchema>;

export interface AuthTokensResponse {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
}
