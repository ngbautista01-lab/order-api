import {
  AdminGetUserCommand,
  AdminGetUserCommandInput,
  AdminDeleteUserCommand,
  AdminDeleteUserCommandInput,
  AdminGetUserCommandOutput,
  AttributeType,
  CognitoIdentityProviderClient,
  ConfirmSignUpCommand,
  ConfirmSignUpCommandInput,
  InitiateAuthCommand,
  InitiateAuthCommandInput,
  ListUsersCommand,
  ListUsersCommandInput,
  UserType,
  RevokeTokenCommand,
  RevokeTokenCommandInput,
  SignUpCommand,
  SignUpCommandInput,
  UpdateUserAttributesCommand,
  UpdateUserAttributesCommandInput,
} from '@aws-sdk/client-cognito-identity-provider';
import { createHmac } from 'crypto';
import { UserBranch, UserRole } from '../domain/auth.types';
import { User } from '../domain/user.entity';
import { AuthPort, AuthTokens, AuthUserView } from '../ports/identity.port';
import { badRequest, conflict, notFound, unauthorized } from '../../../shared/http/app-error';

const client = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION,
});

function getRequiredEnv(name: 'COGNITO_CLIENT_ID' | 'COGNITO_USER_POOL_ID'): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not defined`);
  }
  return value;
}

function getOptionalClientSecret(): string | undefined {
  const value = process.env.COGNITO_CLIENT_SECRET?.trim();
  return value ? value : undefined;
}

function getSecretHash(username: string): string | undefined {
  const clientId = getRequiredEnv('COGNITO_CLIENT_ID');
  const clientSecret = getOptionalClientSecret();

  if (!clientSecret) {
    return undefined;
  }

  return createHmac('sha256', clientSecret)
    .update(`${username}${clientId}`)
    .digest('base64');
}

function toE164(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (rawPhone.trim().startsWith('+')) {
    return `+${digits}`;
  }

  return `+1${digits}`;
}

function attr(attributes: AttributeType[] | undefined, name: string): string | undefined {
  const value = attributes?.find((attribute) => attribute.Name === name)?.Value;
  return value?.trim() || undefined;
}

function toAuthUserViewFromUserType(user: UserType): AuthUserView {
  const attributes = user.Attributes ?? [];
  const fullName = attr(attributes, 'name');
  const givenName = attr(attributes, 'given_name');
  const familyName = attr(attributes, 'family_name');

  return {
    id: attr(attributes, 'sub') ?? user.Username ?? '',
    email: attr(attributes, 'email'),
    name: givenName ?? fullName,
    lastname: familyName,
    phone: attr(attributes, 'phone_number'),
    address: attr(attributes, 'address'),
    role: attr(attributes, 'custom:role') as UserRole | undefined,
    branch: attr(attributes, 'custom:branch') as UserBranch | undefined,
    status: attr(attributes, 'custom:status') ?? user.UserStatus,
    enabled: user.Enabled,
    createdDate: user.UserCreateDate,
    updatedDate: user.UserLastModifiedDate,
  };
}

function toAuthUserViewFromAdminGetUser(response: AdminGetUserCommandOutput): AuthUserView {
  const attributes = response.UserAttributes ?? [];
  const fullName = attr(attributes, 'name');
  const givenName = attr(attributes, 'given_name');
  const familyName = attr(attributes, 'family_name');

  return {
    id: attr(attributes, 'sub') ?? response.Username ?? '',
    email: attr(attributes, 'email'),
    name: givenName ?? fullName,
    lastname: familyName,
    phone: attr(attributes, 'phone_number'),
    address: attr(attributes, 'address'),
    role: attr(attributes, 'custom:role') as UserRole | undefined,
    branch: attr(attributes, 'custom:branch') as UserBranch | undefined,
    status: attr(attributes, 'custom:status') ?? response.UserStatus,
    enabled: response.Enabled,
    createdDate: response.UserCreateDate,
    updatedDate: response.UserLastModifiedDate,
  };
}

function mapCognitoError(error: unknown, fallback: string, options?: { maskAuthErrors?: boolean }): never {
  const maskAuthErrors = options?.maskAuthErrors ?? false;

  if (error && typeof error === 'object' && 'name' in error) {
    const cognitoError = error as { name?: string; message?: string };

    switch (cognitoError.name) {
      case 'UsernameExistsException':
        conflict('User already exists');
      case 'CodeMismatchException':
        badRequest('Invalid confirmation code');
      case 'ExpiredCodeException':
        badRequest('Confirmation code has expired');
      case 'InvalidPasswordException':
        badRequest('Password does not meet policy requirements');
      case 'InvalidParameterException':
        badRequest(cognitoError.message ?? 'Invalid request data');
      case 'UserNotFoundException':
        if (maskAuthErrors) {
          unauthorized('Invalid email or password');
        }
        notFound('User not found');
      case 'NotAuthorizedException':
        if (maskAuthErrors) {
          unauthorized('Invalid email or password');
        }
        unauthorized(cognitoError.message ?? fallback);
      case 'UserNotConfirmedException':
        unauthorized('User is not confirmed yet');
      default:
        badRequest(cognitoError.message ?? fallback);
    }
  }

  badRequest(fallback);
}

async function signUpCognito(user: User, password: string): Promise<void> {
  try {
    const clientId = getRequiredEnv('COGNITO_CLIENT_ID');
    const secretHash = getSecretHash(user.email);
    const fullName = `${user.name} ${user.lastname}`.trim();

    const params: SignUpCommandInput = {
      ClientId: clientId,
      Username: user.email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: user.email },
        { Name: 'name', Value: fullName },
        { Name: 'given_name', Value: user.name },
        { Name: 'family_name', Value: user.lastname },
        { Name: 'custom:role', Value: user.role },
        { Name: 'custom:branch', Value: user.branch },
        ...(user.phone ? [{ Name: 'phone_number', Value: toE164(user.phone) }] : []),
      ],
      ...(secretHash ? { SecretHash: secretHash } : {}),
    };

    await client.send(new SignUpCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito registration failed');
  }
}

async function updateUserCognito(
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
  try {
    const attributes: AttributeType[] = [
      { Name: 'custom:role', Value: updates.role },
      { Name: 'custom:branch', Value: updates.branch },
    ];

    if (updates.name) {
      attributes.push({ Name: 'given_name', Value: updates.name });
    }

    if (updates.lastname) {
      attributes.push({ Name: 'family_name', Value: updates.lastname });
    }

    if (updates.name && updates.lastname) {
      attributes.push({ Name: 'name', Value: `${updates.name} ${updates.lastname}`.trim() });
    }

    if (updates.phone) {
      attributes.push({ Name: 'phone_number', Value: toE164(updates.phone) });
    }

    if (updates.address) {
      attributes.push({ Name: 'address', Value: updates.address });
    }

    const params: UpdateUserAttributesCommandInput = {
      AccessToken: accessToken,
      UserAttributes: attributes,
    };

    await client.send(new UpdateUserAttributesCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito update failed');
  }
}

async function confirmSignUpCognito(email: string, code: string): Promise<void> {
  try {
    const clientId = getRequiredEnv('COGNITO_CLIENT_ID');
    const secretHash = getSecretHash(email);
    const params: ConfirmSignUpCommandInput = {
      ClientId: clientId,
      Username: email,
      ConfirmationCode: code,
      ...(secretHash ? { SecretHash: secretHash } : {}),
    };

    await client.send(new ConfirmSignUpCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito confirmation failed');
  }
}

async function loginCognito(email: string, password: string): Promise<AuthTokens> {
  try {
    const clientId = getRequiredEnv('COGNITO_CLIENT_ID');
    const secretHash = getSecretHash(email);
    const params: InitiateAuthCommandInput = {
      ClientId: clientId,
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
        ...(secretHash ? { SECRET_HASH: secretHash } : {}),
      },
    };

    const response = await client.send(new InitiateAuthCommand(params));
    const result = response.AuthenticationResult;

    if (!result?.AccessToken) {
      throw new Error('Cognito did not return access token');
    }

    return {
      accessToken: result.AccessToken,
      idToken: result.IdToken,
      refreshToken: result.RefreshToken,
      expiresIn: result.ExpiresIn,
      tokenType: result.TokenType,
    };
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito login failed', { maskAuthErrors: true });
  }
}

async function logoutCognito(refreshToken: string): Promise<void> {
  try {
    const clientId = getRequiredEnv('COGNITO_CLIENT_ID');
    const clientSecret = getOptionalClientSecret();
    const params: RevokeTokenCommandInput = {
      ClientId: clientId,
      Token: refreshToken,
      ...(clientSecret ? { ClientSecret: clientSecret } : {}),
    };

    await client.send(new RevokeTokenCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito logout failed');
  }
}

async function deleteUserCognito(email: string): Promise<void> {
  try {
    const userPoolId = getRequiredEnv('COGNITO_USER_POOL_ID');
    const params: AdminDeleteUserCommandInput = {
      UserPoolId: userPoolId,
      Username: email,
    };

    await client.send(new AdminDeleteUserCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito delete user failed');
  }
}

async function listUsersCognito(filters?: { role?: UserRole; branch?: UserBranch }): Promise<AuthUserView[]> {
  try {
    const userPoolId = getRequiredEnv('COGNITO_USER_POOL_ID');
    const users: AuthUserView[] = [];
    let paginationToken: string | undefined;

    do {
      const params: ListUsersCommandInput = {
        UserPoolId: userPoolId,
        Limit: 60,
        PaginationToken: paginationToken,
      };

      const response = await client.send(new ListUsersCommand(params));
      const mapped = (response.Users ?? []).map(toAuthUserViewFromUserType);
      users.push(...mapped);
      paginationToken = response.PaginationToken;
    } while (paginationToken);

    return users.filter((user) => {
      if (filters?.role && user.role !== filters.role) {
        return false;
      }
      if (filters?.branch && user.branch !== filters.branch) {
        return false;
      }
      return true;
    });
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito list users failed');
  }
}

async function getUserByIdCognito(id: string): Promise<AuthUserView | null> {
  try {
    const userPoolId = getRequiredEnv('COGNITO_USER_POOL_ID');
    const tryFilters = [`sub = "${id}"`, `email = "${id}"`];

    for (const filter of tryFilters) {
      const response = await client.send(
        new ListUsersCommand({
          UserPoolId: userPoolId,
          Limit: 1,
          Filter: filter,
        })
      );

      const found = response.Users?.[0];
      if (found) {
        return toAuthUserViewFromUserType(found);
      }
    }

    const params: AdminGetUserCommandInput = {
      UserPoolId: userPoolId,
      Username: id,
    };
    const response = await client.send(new AdminGetUserCommand(params));
    return toAuthUserViewFromAdminGetUser(response);
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'name' in error) {
      const cognitoError = error as { name?: string };
      if (cognitoError.name === 'UserNotFoundException') {
        return null;
      }
    }
    mapCognitoError(error, 'Cognito get user failed');
  }
}

export class CognitoIdentityRepository implements AuthPort {
  async create(user: User, password: string): Promise<User> {
    await signUpCognito(user, password);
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
    await updateUserCognito(accessToken, updates);
  }

  async confirm(email: string, code: string): Promise<void> {
    await confirmSignUpCognito(email, code);
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    return loginCognito(email, password);
  }

  async logout(refreshToken: string): Promise<void> {
    await logoutCognito(refreshToken);
  }

  async delete(email: string): Promise<void> {
    await deleteUserCognito(email);
  }

  async getUsers(filters?: { role?: UserRole; branch?: UserBranch }): Promise<AuthUserView[]> {
    return listUsersCognito(filters);
  }

  async getUserById(id: string): Promise<AuthUserView | null> {
    return getUserByIdCognito(id);
  }
}
