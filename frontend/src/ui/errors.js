/*
  Turns an error from api/core.js into words for the screen.
  - network down / server not running -> TypeError from fetch
  - server error without a JSON body  -> core.js throws "Request failed"
  - otherwise                         -> the contract's human readable "error" message
*/
export default function friendlyError(err) {
  if (err instanceof TypeError) return "Couldn’t reach the server. Check your connection and try again.";
  if (!err?.message || err.message === "Request failed") return "Something went wrong on the server. Try again in a moment.";
  return err.message;
}
