export type UserRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
export enum UserBranchEnum {
  ALL = 'ALL',
  NORTH = 'NORTH',
  SOUTH = 'SOUTH',
  EAST = 'EAST',
  WEST = 'WEST',
  CENTRAL = 'CENTRAL',
}

export type UserBranch = UserBranchEnum;
