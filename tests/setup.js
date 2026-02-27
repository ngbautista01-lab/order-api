if (!global.crypto || typeof global.crypto.randomUUID !== 'function') {
  const nodeCrypto = require('crypto');
  Object.defineProperty(global, 'crypto', {
    value: {
      randomUUID: nodeCrypto.randomUUID,
    },
    configurable: true,
  });
}
