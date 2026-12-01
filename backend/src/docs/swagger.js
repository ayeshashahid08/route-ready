const router = require('express').Router();

// Docs are for development only. In production this router stays empty.
if (process.env.NODE_ENV !== 'production') {
  const swaggerUi = require('swagger-ui-express');
  const spec = require('./openapi.json');
  router.use('/', swaggerUi.serve, swaggerUi.setup(spec, {
    swaggerOptions: { persistAuthorization: true },
  }));
}

module.exports = router;
