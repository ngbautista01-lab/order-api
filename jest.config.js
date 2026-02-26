module.exports = {
  roots: ['<rootDir>/tests', '<rootDir>/.test-dist'],
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/tests/setup.js'],
  testMatch: ['**/tests/**/*.test.js'],
  moduleFileExtensions: ['ts', 'js', 'json', 'node'],
  modulePathIgnorePatterns: ['<rootDir>/.serverless/'],
  clearMocks: true,
  resetMocks: false,
  restoreMocks: true,
};
