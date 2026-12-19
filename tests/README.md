# Unit tests

Run with Node.js 22 or newer:

```bash
npm run test:unit
```

The suite covers legacy account-balance behavior, exact-money primitives,
money-aware balance calculations, the legacy transaction adapter,
application-level transaction commands, and the AsyncStorage repository
boundary (including ordered writes and legacy transfer loading).
