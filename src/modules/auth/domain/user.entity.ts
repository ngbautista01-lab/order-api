import { UserBranch, UserRole, UserStatus } from './auth.types';

export interface User {
  id: string;
  name: string;
  lastname: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  branch: UserBranch;
  status: UserStatus;
  createdDate: Date;
  updatedDate: Date;
}

export class UserEntity implements User {
  constructor(
    public id: string,
    public name: string,
    public lastname: string,
    public email: string,
    public phone: string,
    public address: string,
    public role: UserRole,
    public branch: UserBranch,
    public status: UserStatus,
    public createdDate: Date,
    public updatedDate: Date
  ) {}

  activate() {
    this.status = 'ACTIVE';
  }

  block() {
    this.status = 'BLOCKED';
  }
}
