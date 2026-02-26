import {
  AttributeType,
  CognitoIdentityProviderClient,
  ConfirmSignUpCommand,
  ConfirmSignUpCommandInput,
  InitiateAuthCommand,
  InitiateAuthCommandInput,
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
import { AuthRepository, AuthTokens } from '../ports/identity.port';

if (!process.env.COGNITO_CLIENT_ID) {
  throw new Error('COGNITO_CLIENT_ID is not defined');
}

const client = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION,
});

const CLIENT_ID = process.env.COGNITO_CLIENT_ID;
const CLIENT_SECRET = process.env.COGNITO_CLIENT_SECRET;

function getSecretHash(username: string): string | undefined {
  if (!CLIENT_SECRET) {
    return undefined;
  }

  return createHmac('sha256', CLIENT_SECRET)
    .update(`${username}${CLIENT_ID}`)
    .digest('base64');
}

function toE164(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (rawPhone.trim().startsWith('+')) {
    return `+${digits}`;
  }

  return `+1${digits}`;
}

function mapCognitoError(error: unknown, fallback: string): never {
  if (error && typeof error === 'object' && 'name' in error) {
    const cognitoError = error as { name?: string; message?: string };

    switch (cognitoError.name) {
      case 'UsernameExistsException':
        throw new Error('User already exists');
      case 'CodeMismatchException':
        throw new Error('Invalid confirmation code');
      case 'ExpiredCodeException':
        throw new Error('Confirmation code has expired');
      case 'InvalidPasswordException':
        throw new Error('Password does not meet policy requirements');
      case 'InvalidParameterException':
        throw new Error(cognitoError.message ?? 'Invalid request data');
      case 'UserNotFoundException':
      case 'NotAuthorizedException':
        throw new Error('Invalid email or password');
      case 'UserNotConfirmedException':
        throw new Error('User is not confirmed yet');
      default:
        throw new Error(cognitoError.message ?? fallback);
    }
  }

  throw new Error(fallback);
}

async function signUpCognito(user: User, password: string): Promise<void> {
  try {
    const secretHash = getSecretHash(user.email);
    const fullName = `${user.name} ${user.lastname}`.trim();

    const params: SignUpCommandInput = {
      ClientId: CLIENT_ID,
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
    const secretHash = getSecretHash(email);
    const params: ConfirmSignUpCommandInput = {
      ClientId: CLIENT_ID,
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
    const secretHash = getSecretHash(email);
    const params: InitiateAuthCommandInput = {
      ClientId: CLIENT_ID,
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
    mapCognitoError(error, 'Cognito login failed');
  }
}

async function logoutCognito(refreshToken: string): Promise<void> {
  try {
    const params: RevokeTokenCommandInput = {
      ClientId: CLIENT_ID,
      Token: refreshToken,
      ...(CLIENT_SECRET ? { ClientSecret: CLIENT_SECRET } : {}),
    };

    await client.send(new RevokeTokenCommand(params));
  } catch (error: unknown) {
    mapCognitoError(error, 'Cognito logout failed');
  }
}

export class CognitoIdentityRepository implements AuthRepository {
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
}
