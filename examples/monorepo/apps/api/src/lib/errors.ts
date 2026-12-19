/** A request the caller can fix. The API answers 400 with the message. */
export class ValidationError extends Error {
  override readonly name = "ValidationError";
  constructor(readonly issues: string[]) {
    super(issues.join("; "));
  }
}
