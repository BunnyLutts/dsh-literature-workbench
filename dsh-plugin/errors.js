export class WorkbenchError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'WorkbenchError';
    this.code = code;
  }
}
