// A tiny error type that carries an HTTP status code. Routes throw these, and the
// error-handling middleware turns them into clean JSON responses.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
