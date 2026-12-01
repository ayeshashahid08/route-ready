// An error we throw on purpose. It carries the HTTP status and the machine-readable
// code from docs/API.md, so the error handler can answer in the contract's format.
class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
module.exports = ApiError;
