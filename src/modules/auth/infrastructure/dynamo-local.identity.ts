import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { UserBranch, UserRole } from '../domain/auth.types';
import { User } from '../domain/user.entity';
import { AuthPort, AuthTokens, AuthUserView } from '../ports/identity.port';
import { conflict, notFound, unauthorized } from '../../../shared/http/app-error';
import { dynamoDocumentClient } from '../../../shared/db/dynamo';

interface StoredLocalUser {
  pk: string;
  sk: string;
  entity: 'USER';
  id: string;
  email: string;
  name: string;
  lastname: string;
  phone: string;
  address: string;
  role: UserRole;
  branch: UserBranch;
  status: string;
  passwordHash: string;
  confirmed: boolean;
  createdDate: string;
  updatedDate: string;
}

interface LocalUserEmailIndex {
  pk: string;
  sk: string;
  entity: 'USER_EMAIL';
  userId: string;
  email: string;
}

function getUsersTableName(): string {
  const value = process.env.USERS_TABLE?.trim();
  if (!value) {
    throw new Error('USERS_TABLE is not configured');
  }
  return value;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function emailIndexKey(email: string): string {
  return `EMAIL#${normalizeEmail(email)}`;
}

function base64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function buildLocalJwt(user: StoredLocalUser, tokenUse: 'access' | 'id'): string {
  const now = Math.floor(Date.now() / 1000);
  const issuer =
    process.env.COGNITO_ISSUER_URL ??
    'https://cognito-idp.us-east-1.amazonaws.com/local-user-pool';
  const audience = process.env.COGNITO_CLIENT_ID ?? 'local-client-id';
  const header = { alg: 'none', typ: 'JWT' };
  const payload = {
    sub: user.id,
    email: user.email,
    iss: issuer,
    aud: audience,
    exp: now + 3600,
    iat: now,
    token_use: tokenUse,
    role: user.role,
    branch: user.branch,
    status: user.status,
    'custom:role': user.role,
    'custom:branch': user.branch,
    'custom:status': user.status,
  };

  return `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}.x`;
}

function decodeLocalJwt(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    unauthorized('Invalid access token');
  }

  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const normalized = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    return JSON.parse(Buffer.from(normalized, 'base64').toString('utf8')) as Record<string, unknown>;
  } catch {
    unauthorized('Invalid access token');
  }
}

function toStoredUser(user: User, passwordHash: string): StoredLocalUser {
  return {
    pk: `USER#${user.id}`,
    sk: `USER#${user.id}`,
    entity: 'USER',
    id: user.id,
    email: normalizeEmail(user.email),
    name: user.name,
    lastname: user.lastname,
    phone: user.phone,
    address: user.address,
    role: user.role,
    branch: user.branch,
    status: user.status,
    passwordHash,
    confirmed: false,
    createdDate: user.createdDate.toISOString(),
    updatedDate: user.updatedDate.toISOString(),
  };
}

function toLocalUserEmailIndex(user: User): LocalUserEmailIndex {
  const email = normalizeEmail(user.email);
  return {
    pk: emailIndexKey(email),
    sk: emailIndexKey(email),
    entity: 'USER_EMAIL',
    userId: user.id,
    email,
  };
}

function toAuthUserView(user: StoredLocalUser): AuthUserView {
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
    createdDate: new Date(user.createdDate),
    updatedDate: new Date(user.updatedDate),
  };
}

async function findUserByEmail(email: string): Promise<StoredLocalUser | null> {
  const normalizedEmail = normalizeEmail(email);
  const index = await dynamoDocumentClient.send(
    new GetCommand({
      TableName: getUsersTableName(),
      Key: {
        pk: emailIndexKey(normalizedEmail),
        sk: emailIndexKey(normalizedEmail),
      },
      ConsistentRead: true,
    })
  );

  const userId = (index.Item as LocalUserEmailIndex | undefined)?.userId;
  if (userId) {
    const direct = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: getUsersTableName(),
        Key: {
          pk: `USER#${userId}`,
          sk: `USER#${userId}`,
        },
        ConsistentRead: true,
      })
    );

    return (direct.Item as StoredLocalUser | undefined) ?? null;
  }

  const result = await dynamoDocumentClient.send(
    new ScanCommand({
      TableName: getUsersTableName(),
      ConsistentRead: true,
      FilterExpression: '#entity = :entity AND #email = :email',
      ExpressionAttributeNames: {
        '#entity': 'entity',
        '#email': 'email',
      },
      ExpressionAttributeValues: {
        ':entity': 'USER',
        ':email': normalizedEmail,
      },
      Limit: 1,
    })
  );

  return (result.Items?.[0] as StoredLocalUser | undefined) ?? null;
}

async function findUserByIdOrEmail(id: string): Promise<StoredLocalUser | null> {
  const direct = await dynamoDocumentClient.send(
    new GetCommand({
      TableName: getUsersTableName(),
      Key: {
        pk: `USER#${id}`,
        sk: `USER#${id}`,
      },
    })
  );

  if (direct.Item) {
    return direct.Item as StoredLocalUser;
  }

  return findUserByEmail(id);
}

export class DynamoLocalIdentityRepository implements AuthPort {
  async create(user: User, password: string): Promise<User> {
    const existing = await findUserByEmail(user.email);
    if (existing) {
      conflict('User already exists');
    }

    const passwordHash = await bcrypt.hash(password, 8);
    const stored = toStoredUser(user, passwordHash);
    const emailIndex = toLocalUserEmailIndex(user);

    await dynamoDocumentClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: getUsersTableName(),
              Item: stored,
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          {
            Put: {
              TableName: getUsersTableName(),
              Item: emailIndex,
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
        ],
      })
    );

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
    const claims = decodeLocalJwt(accessToken);
    const userId = typeof claims.sub === 'string' ? claims.sub : undefined;
    if (!userId) {
      unauthorized('Invalid access token');
    }

    const current = await findUserByIdOrEmail(userId);
    if (!current) {
      notFound('User not found');
    }

    await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: getUsersTableName(),
        Key: { pk: current.pk, sk: current.sk },
        UpdateExpression:
          'SET #name = :name, #lastname = :lastname, #phone = :phone, #address = :address, #role = :role, #branch = :branch, #updatedDate = :updatedDate',
        ExpressionAttributeNames: {
          '#name': 'name',
          '#lastname': 'lastname',
          '#phone': 'phone',
          '#address': 'address',
          '#role': 'role',
          '#branch': 'branch',
          '#updatedDate': 'updatedDate',
        },
        ExpressionAttributeValues: {
          ':name': updates.name ?? current.name,
          ':lastname': updates.lastname ?? current.lastname,
          ':phone': updates.phone ?? current.phone,
          ':address': updates.address ?? current.address,
          ':role': updates.role,
          ':branch': updates.branch,
          ':updatedDate': new Date().toISOString(),
        },
      })
    );
  }

  async confirm(email: string): Promise<void> {
    const user = await findUserByEmail(email);
    if (!user) {
      notFound('User not found');
    }

    await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: getUsersTableName(),
        Key: { pk: user.pk, sk: user.sk },
        UpdateExpression: 'SET #confirmed = :confirmed, #updatedDate = :updatedDate',
        ExpressionAttributeNames: {
          '#confirmed': 'confirmed',
          '#updatedDate': 'updatedDate',
        },
        ExpressionAttributeValues: {
          ':confirmed': true,
          ':updatedDate': new Date().toISOString(),
        },
      })
    );
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    const user = await findUserByEmail(email);
    if (!user) {
      unauthorized('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      unauthorized('Invalid email or password');
    }
    if (!user.confirmed) {
      unauthorized('User is not confirmed yet');
    }

    return {
      accessToken: buildLocalJwt(user, 'access'),
      idToken: buildLocalJwt(user, 'id'),
      refreshToken: `local-refresh-${randomUUID()}`,
      expiresIn: 3600,
      tokenType: 'Bearer',
    };
  }

  async logout(_refreshToken: string): Promise<void> {}

  async delete(email: string): Promise<void> {
    const user = await findUserByEmail(email);
    if (!user) {
      notFound('User not found');
    }

    await dynamoDocumentClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Delete: {
              TableName: getUsersTableName(),
              Key: { pk: user.pk, sk: user.sk },
            },
          },
          {
            Delete: {
              TableName: getUsersTableName(),
              Key: {
                pk: emailIndexKey(user.email),
                sk: emailIndexKey(user.email),
              },
            },
          },
        ],
      })
    );
  }

  async getUsers(filters?: { role?: UserRole; branch?: UserBranch }): Promise<AuthUserView[]> {
    const result = await dynamoDocumentClient.send(
      new ScanCommand({
        TableName: getUsersTableName(),
        ConsistentRead: true,
        FilterExpression: '#entity = :entity',
        ExpressionAttributeNames: {
          '#entity': 'entity',
        },
        ExpressionAttributeValues: {
          ':entity': 'USER',
        },
      })
    );

    return (result.Items ?? [])
      .map((item) => item as StoredLocalUser)
      .filter((user) => (!filters?.role || user.role === filters.role) && (!filters?.branch || user.branch === filters.branch))
      .map(toAuthUserView);
  }

  async getUserById(id: string): Promise<AuthUserView | null> {
    const user = await findUserByIdOrEmail(id);
    return user ? toAuthUserView(user) : null;
  }
}
