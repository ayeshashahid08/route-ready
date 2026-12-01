const ApiError = require('./ApiError');

// Checks data against a zod schema. Returns the cleaned data, or throws a 400 error.
// This is the FastAPI/Pydantic equivalent.
module.exports = function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue.path.length ? issue.path.join('.') + ': ' : '';
    throw new ApiError(400, 'VALIDATION_ERROR', where + issue.message);
  }
  return result.data;
};
