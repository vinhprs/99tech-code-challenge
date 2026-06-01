import { Request, Response, NextFunction } from "express";
import { AppError } from "../model/base-error";
import { env } from "../config/env";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...((err as AppError & { details?: unknown }).details
          ? { details: (err as AppError & { details?: unknown }).details }
          : {}),
      },
    });
  }

  const msg = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;
  console.error("Unhandled error:", msg, stack);

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: env.isProd ? "Internal server error" : msg,
    },
  });
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({
    error: { code: "ROUTE_NOT_FOUND", message: "Route not found" },
  });
}
