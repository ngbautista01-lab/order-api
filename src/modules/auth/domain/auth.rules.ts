import { UserBranch, UserBranchEnum, UserRole } from './auth.types';

const ROLE_MAP: Record<string, UserRole> = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
  CUSTOMER: 'CUSTOMER',
};
const BRANCH_MAP: Record<string, UserBranch> = {
  ALL: UserBranchEnum.ALL,
  NORTH: UserBranchEnum.NORTH,
  SOUTH: UserBranchEnum.SOUTH,
  EAST: UserBranchEnum.EAST,
  WEST: UserBranchEnum.WEST,
  CENTRAL: UserBranchEnum.CENTRAL,
};

export function mapUserRoleInput(input: string): UserRole {
  if (!input || !input.trim()) {
    throw new Error('Role is required');
  }

  const normalized = input.trim().toUpperCase();
  const role = ROLE_MAP[normalized];

  if (!role) {
    throw new Error('Invalid role. Allowed values: ADMIN, MANAGER, EMPLOYEE, CUSTOMER');
  }

  return role;
}

export function mapUserRoleOrDefault(input?: string, defaultRole: UserRole = 'CUSTOMER'): UserRole {
  if (!input || !input.trim()) {
    return defaultRole;
  }

  return mapUserRoleInput(input);
}

export function assertCanCreateRole(creatorRole: UserRole, targetRole: UserRole): void {
  if (targetRole === 'ADMIN' && creatorRole !== 'ADMIN') {
    throw new Error('Only ADMIN can create ADMIN');
  }

  if (targetRole === 'MANAGER' && creatorRole !== 'ADMIN') {
    throw new Error('Only ADMIN can create MANAGER');
  }

  if (targetRole === 'EMPLOYEE' && creatorRole !== 'MANAGER' && creatorRole !== 'ADMIN') {
    throw new Error('Only ADMIN or MANAGER can create EMPLOYEE');
  }
}

export function mapUserBranchInput(role: UserRole, input?: string): UserBranch {
  const rawBranch = input?.trim();
  const normalized = rawBranch?.toUpperCase();
  const branch = normalized ? BRANCH_MAP[normalized] : undefined;

  if (role === 'MANAGER' || role === 'EMPLOYEE') {
    if (!rawBranch) {
      throw new Error(`Branch is required for ${role}`);
    }

    if (!branch) {
      throw new Error('Invalid branch. Allowed values: ALL, NORTH, SOUTH, EAST, WEST, CENTRAL');
    }

    if (branch === UserBranchEnum.ALL) {
      throw new Error(`${role} cannot use ALL branch`);
    }

    return branch;
  }

  if (!rawBranch) {
    return UserBranchEnum.ALL;
  }

  if (!branch) {
    throw new Error('Invalid branch. Allowed values: ALL, NORTH, SOUTH, EAST, WEST, CENTRAL');
  }

  return branch;
}
