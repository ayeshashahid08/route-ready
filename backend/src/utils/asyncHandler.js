// Wraps an async route function so that any thrown error is passed to Express's
// error handler. Without this, an error inside an async function can hang the request.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
