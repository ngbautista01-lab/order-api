require('ts-node').register({
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
    moduleResolution: 'node',
  },
});

if (!global.crypto || typeof global.crypto.randomUUID !== 'function') {
  const nodeCrypto = require('crypto');
  global.crypto = {
    randomUUID: nodeCrypto.randomUUID,
  };
}
