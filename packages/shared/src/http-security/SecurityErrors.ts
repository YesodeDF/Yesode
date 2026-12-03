export class SecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class RateLimitExceededError extends SecurityError {
  public readonly retryAfterSeconds: number;

  constructor(
    retryAfterSeconds = 60,
    message = 'Too many requests in a short period. Please wait a moment and try again.'
  ) {
    super(message);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class BotDetectedError extends SecurityError {
  constructor(message = 'Automated bot behavior detected. Access denied.') {
    super(message);
  }
}

export class UnauthorizedError extends SecurityError {
  constructor(message = 'Unauthorized access or invalid session token.') {
    super(message);
  }
}
