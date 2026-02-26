"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CognitoIdentityRepository = void 0;
const client_cognito_identity_provider_1 = require("@aws-sdk/client-cognito-identity-provider");
const crypto_1 = require("crypto");
if (!process.env.COGNITO_CLIENT_ID) {
    throw new Error('COGNITO_CLIENT_ID is not defined');
}
const client = new client_cognito_identity_provider_1.CognitoIdentityProviderClient({
    region: process.env.AWS_REGION,
});
const CLIENT_ID = process.env.COGNITO_CLIENT_ID;
const CLIENT_SECRET = process.env.COGNITO_CLIENT_SECRET;
function getSecretHash(username) {
    if (!CLIENT_SECRET) {
        return undefined;
    }
    return (0, crypto_1.createHmac)('sha256', CLIENT_SECRET)
        .update(`${username}${CLIENT_ID}`)
        .digest('base64');
}
function toE164(rawPhone) {
    const digits = rawPhone.replace(/\D/g, '');
    if (rawPhone.trim().startsWith('+')) {
        return `+${digits}`;
    }
    return `+1${digits}`;
}
function mapCognitoError(error, fallback) {
    var _a, _b;
    if (error && typeof error === 'object' && 'name' in error) {
        const cognitoError = error;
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
                throw new Error((_a = cognitoError.message) !== null && _a !== void 0 ? _a : 'Invalid request data');
            case 'UserNotFoundException':
            case 'NotAuthorizedException':
                throw new Error('Invalid email or password');
            case 'UserNotConfirmedException':
                throw new Error('User is not confirmed yet');
            default:
                throw new Error((_b = cognitoError.message) !== null && _b !== void 0 ? _b : fallback);
        }
    }
    throw new Error(fallback);
}
async function signUpCognito(user, password) {
    try {
        const secretHash = getSecretHash(user.email);
        const fullName = `${user.name} ${user.lastname}`.trim();
        const params = {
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
        await client.send(new client_cognito_identity_provider_1.SignUpCommand(params));
    }
    catch (error) {
        mapCognitoError(error, 'Cognito registration failed');
    }
}
async function updateUserCognito(accessToken, updates) {
    try {
        const attributes = [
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
        const params = {
            AccessToken: accessToken,
            UserAttributes: attributes,
        };
        await client.send(new client_cognito_identity_provider_1.UpdateUserAttributesCommand(params));
    }
    catch (error) {
        mapCognitoError(error, 'Cognito update failed');
    }
}
async function confirmSignUpCognito(email, code) {
    try {
        const secretHash = getSecretHash(email);
        const params = {
            ClientId: CLIENT_ID,
            Username: email,
            ConfirmationCode: code,
            ...(secretHash ? { SecretHash: secretHash } : {}),
        };
        await client.send(new client_cognito_identity_provider_1.ConfirmSignUpCommand(params));
    }
    catch (error) {
        mapCognitoError(error, 'Cognito confirmation failed');
    }
}
async function loginCognito(email, password) {
    try {
        const secretHash = getSecretHash(email);
        const params = {
            ClientId: CLIENT_ID,
            AuthFlow: 'USER_PASSWORD_AUTH',
            AuthParameters: {
                USERNAME: email,
                PASSWORD: password,
                ...(secretHash ? { SECRET_HASH: secretHash } : {}),
            },
        };
        const response = await client.send(new client_cognito_identity_provider_1.InitiateAuthCommand(params));
        const result = response.AuthenticationResult;
        if (!(result === null || result === void 0 ? void 0 : result.AccessToken)) {
            throw new Error('Cognito did not return access token');
        }
        return {
            accessToken: result.AccessToken,
            idToken: result.IdToken,
            refreshToken: result.RefreshToken,
            expiresIn: result.ExpiresIn,
            tokenType: result.TokenType,
        };
    }
    catch (error) {
        mapCognitoError(error, 'Cognito login failed');
    }
}
async function logoutCognito(refreshToken) {
    try {
        const params = {
            ClientId: CLIENT_ID,
            Token: refreshToken,
            ...(CLIENT_SECRET ? { ClientSecret: CLIENT_SECRET } : {}),
        };
        await client.send(new client_cognito_identity_provider_1.RevokeTokenCommand(params));
    }
    catch (error) {
        mapCognitoError(error, 'Cognito logout failed');
    }
}
class CognitoIdentityRepository {
    async create(user, password) {
        await signUpCognito(user, password);
        return user;
    }
    async update(accessToken, updates) {
        await updateUserCognito(accessToken, updates);
    }
    async confirm(email, code) {
        await confirmSignUpCognito(email, code);
    }
    async login(email, password) {
        return loginCognito(email, password);
    }
    async logout(refreshToken) {
        await logoutCognito(refreshToken);
    }
}
exports.CognitoIdentityRepository = CognitoIdentityRepository;
