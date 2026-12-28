'use strict';

class ValidationError extends Error {
  constructor(message, code, details) {
    super(message);
    this.name = 'ValidationError';
    this.code = code || 'validation_error';
    this.details = details || null;
  }
}

class ThermalAbortError extends ValidationError {
  constructor(message, code, thermal) {
    super(message, code || 'thermal_abort', { thermal: thermal || null });
    this.name = 'ThermalAbortError';
    this.thermal = thermal || null;
    this.noRetry = true;
  }
}

module.exports = { ValidationError, ThermalAbortError };
