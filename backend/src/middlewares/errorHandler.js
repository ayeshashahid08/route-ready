const ApiError = require('../utils/ApiError');

function notFound(req, res) {
  res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' });
}

// Every error ends up here. Errors we threw on purpose keep their status and code.
// Anything unexpected is logged for us and shown to the client as a generic 500,
// so internal details (SQL, file paths) never leak.
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON', code: 'VALIDATION_ERROR' });
  }
  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'Something went wrong', code: 'INTERNAL_ERROR' });
}

module.exports = { notFound, errorHandler };
