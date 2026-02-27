import { randomUUID } from 'crypto';
import { UserBranch, UserRole } from '../domain/auth.types';
import { User } from '../domain/user.entity';
import { AuthPort, AuthTokens, AuthUserView } from '../ports/identity.port';
import { notFound, unauthorized, conflict } from '../../../shared/http/app-error';

type StoredUser = User & { password: string; confirmed: boolean };

const usersByEmail = new Map<string, StoredUser>();
const emailByAccessToken = new Map<string, string>();

function toView(user: StoredUser): AuthUserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    lastname: user.lastname,
    phone: user.phone,
    address: user.address,
    role: user.role,
    branch: user.branch,
    status: user.status,
    enabled: true,
    createdDate: user.createdDate,
    updatedDate: user.updatedDate,
  };
}

export class InMemoryIdentityRepository implements AuthPort {
  async create(user: User, password: string): Promise<User> {
    if (usersByEmail.has(user.email)) {
      conflict('User already exists');
    }
    usersByEmail.set(user.email, {
      ...user,
      password,
      confirmed: false,
    });
    return user;
  }

  async update(
    accessToken: string,
    updates: {
      name?: string;
      lastname?: string;
      phone?: string;
      address?: string;
      role: UserRole;
      branch: UserBranch;
    }
  ): Promise<void> {
    const email = emailByAccessToken.get(accessToken);
    if (!email) {
      unauthorized('Invalid access token');
    }
    const user = usersByEmail.get(email);
    if (!user) {
      notFound('User not found');
    }

    usersByEmail.set(email, {
      ...user,
      ...updates,
      updatedDate: new Date(),
    });
  }

  async confirm(email: string): Promise<void> {
    const user = usersByEmail.get(email);
    if (!user) {
      notFound('User not found');
    }
    usersByEmail.set(email, { ...user, confirmed: true });
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    const user = usersByEmail.get(email);
    if (!user || user.password !== password) {
      unauthorized('Invalid email or password');
    }
    if (!user.confirmed) {
      unauthorized('User is not confirmed yet');
    }

    const accessToken = `local-access-${randomUUID()}`;
    const refreshToken = `local-refresh-${randomUUID()}`;
    emailByAccessToken.set(accessToken, email);
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 3600,
    };
  }

  async logout(_refreshToken: string): Promise<void> {}

  async delete(email: string): Promise<void> {
    if (!usersByEmail.has(email)) {
      notFound('User not found');
    }
    usersByEmail.delete(email);
  }

  async getUsers(filters?: { role?: UserRole; branch?: UserBranch }): Promise<AuthUserView[]> {
    return Array.from(usersByEmail.values())
      .filter((user) => (!filters?.role || user.role === filters.role) && (!filters?.branch || user.branch === filters.branch))
      .map(toView);
  }

  async getUserById(id: string): Promise<AuthUserView | null> {
    const found = Array.from(usersByEmail.values()).find((user) => user.id === id || user.email === id);
    return found ? toView(found) : null;
  }
}
