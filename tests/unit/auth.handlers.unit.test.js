const mockRegister = jest.fn();
const mockConfirm = jest.fn();
const mockLogin = jest.fn();
const mockLogout = jest.fn();
const mockUpdateUser = jest.fn();

jest.mock('../../src/modules/auth/application/service.ts', () => ({
  AuthService: jest.fn().mockImplementation(() => ({
    register: mockRegister,
    confirm: mockConfirm,
    login: mockLogin,
    logout: mockLogout,
    updateUser: mockUpdateUser,
  })),
}));

jest.mock('../../src/modules/auth/infrastructure/cognito.identity.ts', () => ({
  CognitoIdentityRepository: jest.fn().mockImplementation(() => ({})),
}));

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

describe('auth handlers unit', () => {
  beforeEach(() => {
    mockRegister.mockReset();
    mockConfirm.mockReset();
    mockLogin.mockReset();
    mockLogout.mockReset();
    mockUpdateUser.mockReset();
  });

  test('register returns 201', async () => {
    mockRegister.mockImplementation(() => Promise.resolve({ id: 'u1' }));
    const event = createEvent(
      {
        name: 'Ana',
        lastname: 'Lopez',
        email: 'ana@demo.com',
        password: 'Passw0rd123!',
        phone: '8295551111',
        address: 'SD',
        role: 'MANAGER',
        branch: 'NORTH',
      },
      { headers: { 'x-user-role': 'ADMIN' } }
    );

    const result = await handlers.register(event);

    expect(result.statusCode).toBe(201);
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ email: 'ana@demo.com' }), 'ADMIN');
  });

  test('confirm returns 200', async () => {
    mockConfirm.mockImplementation(() => Promise.resolve(undefined));
    const event = createEvent({ email: 'ana@demo.com', code: '123456' });

    const result = await handlers.confirm(event);

    expect(result.statusCode).toBe(200);
    expect(mockConfirm).toHaveBeenCalledWith({ email: 'ana@demo.com', code: '123456' });
  });

  test('login returns 200', async () => {
    mockLogin.mockImplementation(() => Promise.resolve({ accessToken: 'a1' }));
    const event = createEvent({ email: 'ana@demo.com', password: 'Passw0rd123!' });

    const result = await handlers.login(event);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual({ accessToken: 'a1' });
    expect(mockLogin).toHaveBeenCalledWith({ email: 'ana@demo.com', password: 'Passw0rd123!' });
  });

  test('logout returns 200', async () => {
    mockLogout.mockImplementation(() => Promise.resolve(undefined));
    const event = createEvent({ refreshToken: 'r1' });

    const result = await handlers.logout(event);

    expect(result.statusCode).toBe(200);
    expect(mockLogout).toHaveBeenCalledWith({ refreshToken: 'r1' });
  });

  test('updateUser returns 200', async () => {
    mockUpdateUser.mockImplementation(() => Promise.resolve(undefined));
    const event = createEvent(
      { role: 'EMPLOYEE', branch: 'SOUTH' },
      {
        headers: {
          'x-user-id': 'manager-1',
          'x-user-role': 'MANAGER',
          authorization: 'Bearer access-token-1',
        },
      }
    );

    const result = await handlers.updateUser(event);

    expect(result.statusCode).toBe(200);
    expect(mockUpdateUser).toHaveBeenCalledWith(
      { role: 'EMPLOYEE', branch: 'SOUTH' },
      'MANAGER',
      'access-token-1'
    );
  });

  test('register returns 400 when body is invalid', async () => {
    const event = {
      body: '{bad-json',
      headers: { 'x-user-role': 'ADMIN' },
      requestContext: { authorizer: {} },
    };

    const result = await handlers.register(event);

    expect(result.statusCode).toBe(400);
    expect(mockRegister).not.toHaveBeenCalled();
  });
});

