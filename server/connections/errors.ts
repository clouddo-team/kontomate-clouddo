/** A connector's failure: the message is an error code the app translates (error.<code>), status the HTTP status. */
export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
