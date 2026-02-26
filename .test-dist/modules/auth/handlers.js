"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUser = exports.logout = exports.login = exports.confirm = exports.register = void 0;
const service_1 = require("./application/service");
const cognito_identity_1 = require("./infrastructure/cognito.identity");
const schema_1 = require("./schema");
const repository = new cognito_identity_1.CognitoIdentityRepository();
const service = new service_1.AuthService(repository);
function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    };
}
function parseJsonBody(event) {
    if (!event.body) {
        throw new Error('Body is required');
    }
    try {
        return JSON.parse(event.body);
    }
    catch (_a) {
        throw new Error('Body must be a valid JSON');
    }
}
function validateBody(schema, payload) {
    const result = schema.safeParse(payload);
    if (!result.success) {
        const details = result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
        }));
        throw new Error(`Validation failed: ${JSON.stringify(details)}`);
    }
    return result.data;
}
function getCreatorRole(event) {
    var _a;
    const claims = (_a = event.requestContext.authorizer) === null || _a === void 0 ? void 0 : _a.claims;
    const claimRole = (typeof (claims === null || claims === void 0 ? void 0 : claims['custom:role']) === 'string' && claims['custom:role']) ||
        (typeof (claims === null || claims === void 0 ? void 0 : claims.role) === 'string' && claims.role);
    const headerRole = event.headers['x-user-role'] || event.headers['X-User-Role'];
    const role = claimRole || headerRole;
    if (!role) {
        throw new Error('Creator role is required');
    }
    return role;
}
function getAccessToken(event) {
    const authorization = event.headers.authorization || event.headers.Authorization;
    const headerToken = event.headers['x-access-token'] || event.headers['X-Access-Token'];
    const bearerToken = (authorization === null || authorization === void 0 ? void 0 : authorization.startsWith('Bearer ')) ? authorization.slice(7).trim() : undefined;
    const token = bearerToken || headerToken;
    if (!token) {
        throw new Error('Access token is required');
    }
    return token;
}
const register = async (event) => {
    try {
        const payload = parseJsonBody(event);
        const data = validateBody(schema_1.registerRequestSchema, payload);
        const creatorRole = getCreatorRole(event);
        const result = await service.register(data, creatorRole);
        return json(201, result);
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Registration failed';
        return json(400, { error: message });
    }
};
exports.register = register;
const confirm = async (event) => {
    try {
        const payload = parseJsonBody(event);
        const data = validateBody(schema_1.confirmRequestSchema, payload);
        await service.confirm(data);
        return json(200, { message: 'User confirmed successfully' });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Confirmation failed';
        return json(400, { error: message });
    }
};
exports.confirm = confirm;
const login = async (event) => {
    try {
        const payload = parseJsonBody(event);
        const data = validateBody(schema_1.loginRequestSchema, payload);
        const tokens = await service.login(data);
        return json(200, tokens);
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Login failed';
        return json(401, { error: message });
    }
};
exports.login = login;
const logout = async (event) => {
    try {
        const payload = parseJsonBody(event);
        const data = validateBody(schema_1.logoutRequestSchema, payload);
        await service.logout(data);
        return json(200, { message: 'Logout successful' });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Logout failed';
        return json(400, { error: message });
    }
};
exports.logout = logout;
const updateUser = async (event) => {
    try {
        const payload = parseJsonBody(event);
        const data = validateBody(schema_1.updateUserRequestSchema, payload);
        const actorRole = getCreatorRole(event);
        const accessToken = getAccessToken(event);
        await service.updateUser(data, actorRole, accessToken);
        return json(200, { message: 'User updated successfully' });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'User update failed';
        return json(400, { error: message });
    }
};
exports.updateUser = updateUser;
