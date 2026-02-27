const mockState = {
  usersByEmail: new Map(),
  emailByAccessToken: new Map(),
  revokedTokens: new Set(),
};

jest.mock('../../src/modules/auth/infrastructure/cognito.identity.ts', () => {
  class CognitoIdentityRepository {
    async create(user, password) {
      mockState.usersByEmail.set(user.email, Object.assign({}, user, { password: password, confirmed: false }));
      return user;
    }

    async update(accessToken, updates) {
      const email = mockState.emailByAccessToken.get(accessToken);
      if (!email) {
        throw new Error('Invalid access token');
      }

      const user = mockState.usersByEmail.get(email);
      if (!user) {
        throw new Error('User not found');
      }

      mockState.usersByEmail.set(email, Object.assign({}, user, updates));
    }

    async confirm(email) {
      const user = mockState.usersByEmail.get(email);
      if (!user) {
        throw new Error('User not found');
      }

      mockState.usersByEmail.set(email, Object.assign({}, user, { confirmed: true }));
    }

    async login(email, password) {
      const user = mockState.usersByEmail.get(email);
      if (!user || user.password !== password) {
        throw new Error('Invalid email or password');
      }
      if (!user.confirmed) {
        throw new Error('User is not confirmed yet');
      }

      const accessToken = `token-${email}`;
      const refreshToken = `refresh-${email}`;
      mockState.emailByAccessToken.set(accessToken, email);
      return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: 3600 };
    }

    async logout(refreshToken) {
      mockState.revokedTokens.add(refreshToken);
    }
  }

  return { CognitoIdentityRepository };
});

const handlers = require('../../src/modules/auth/handlers.ts');

function createEvent(body, extra) {
  return Object.assign(
    {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {},
    requestContext: { authorizer: {} },
    },
    extra || {}
  );
}

describe('auth e2e flow', () => {
  beforeEach(() => {
    mockState.usersByEmail.clear();
    mockState.emailByAccessToken.clear();
    mockState.revokedTokens.clear();
  });

  test('register -> confirm -> login -> update -> logout', async () => {
    const registerManager = await handlers.register(
      createEvent(
        {
          name: 'Manager',
          lastname: 'One',
          email: 'manager@demo.com',
          password: 'Passw0rd123!',
          phone: '8295551111',
          address: 'SD',
          role: 'MANAGER',
          branch: 'NORTH',
        },
        { headers: { 'x-user-role': 'ADMIN' } }
      )
    );
    expect(registerManager.statusCode).toBe(201);

    const registerEmployee = await handlers.register(
      createEvent(
        {
          name: 'Employee',
          lastname: 'Two',
          email: 'employee@demo.com',
          password: 'Passw0rd123!',
          phone: '8295552222',
          address: 'SD',
          role: 'EMPLOYEE',
          branch: 'SOUTH',
        },
        { headers: { 'x-user-role': 'MANAGER' } }
      )
    );
    expect(registerEmployee.statusCode).toBe(201);

    const forbiddenManagerCreate = await handlers.register(
      createEvent(
        {
          name: 'Manager2',
          lastname: 'Three',
          email: 'manager2@demo.com',
          password: 'Passw0rd123!',
          phone: '8295553333',
          address: 'SD',
          role: 'MANAGER',
          branch: 'EAST',
        },
        { headers: { 'x-user-role': 'MANAGER' } }
      )
    );
    expect(forbiddenManagerCreate.statusCode).toBe(400);

    const confirmManager = await handlers.confirm(
      createEvent({ email: 'manager@demo.com', code: '123456' })
    );
    expect(confirmManager.statusCode).toBe(200);

    const loginManager = await handlers.login(
      createEvent({ email: 'manager@demo.com', password: 'Passw0rd123!' })
    );
    expect(loginManager.statusCode).toBe(200);
    const tokens = JSON.parse(loginManager.body);

    const updateEmployeeRole = await handlers.updateUser(
      createEvent(
        { role: 'EMPLOYEE', branch: 'WEST' },
        {
          headers: {
            'x-user-id': 'manager-actor',
            'x-user-role': 'MANAGER',
            authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      )
    );
    expect(updateEmployeeRole.statusCode).toBe(200);

    const forbiddenUpdate = await handlers.updateUser(
      createEvent(
        { role: 'MANAGER', branch: 'WEST' },
        {
          headers: {
            'x-user-id': 'employee-actor',
            'x-user-role': 'EMPLOYEE',
            authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      )
    );
    expect(forbiddenUpdate.statusCode).toBe(400);

    const logout = await handlers.logout(createEvent({ refreshToken: tokens.refreshToken }));
    expect(logout.statusCode).toBe(200);
    expect(mockState.revokedTokens.has(tokens.refreshToken)).toBe(true);
  });
});

