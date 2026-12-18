/**
 * Erro de negócio com código estável. O frontend traduz pelo `code` (pt/en/es),
 * por isso a `message` é apenas informativa (logs e debugging).
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message?: string,
    public readonly details?: unknown,
  ) {
    super(message ?? code);
    this.name = "AppError";
  }
}

export const Errors = {
  unauthorized: (code = "UNAUTHORIZED") => new AppError(code, 401),
  forbidden: (code = "FORBIDDEN") => new AppError(code, 403),
  notFound: (code = "NOT_FOUND") => new AppError(code, 404),
  conflict: (code: string, details?: unknown) => new AppError(code, 409, undefined, details),
  badRequest: (code: string, details?: unknown) => new AppError(code, 400, undefined, details),
  tooManyRequests: (code: string, details?: unknown) => new AppError(code, 429, undefined, details),
};
