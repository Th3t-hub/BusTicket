/**
 * Circuit Breaker Pattern
 *
 * Prevents cascading failures when a microservice is down.
 * States: CLOSED (normal) → OPEN (failing) → HALF_OPEN (testing recovery)
 *
 * If the payment/booking service is down, users can still search for buses.
 */

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 30000;
    this.failures = 0;
    this.state = 'CLOSED';
    this.nextAttempt = Date.now();
  }

  async execute(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttempt) {
        throw new ServiceUnavailableError(this.name);
      }
      this.state = 'HALF_OPEN';
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  onFailure() {
    this.failures++;
    if (this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.resetTimeout;
      console.warn(`Circuit breaker OPEN for ${this.name}`);
    }
  }

  getStatus() {
    return { name: this.name, state: this.state, failures: this.failures };
  }
}

class ServiceUnavailableError extends Error {
  constructor(serviceName) {
    super(`${serviceName} is temporarily unavailable. Please try again later.`);
    this.statusCode = 503;
    this.serviceName = serviceName;
  }
}

module.exports = { CircuitBreaker, ServiceUnavailableError };
