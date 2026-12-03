import type { ErrorRequestHandler } from "express";

export type ApiError = Error & {
  statusCode?: number;
  code?: string;
};

export const errorHandler: ErrorRequestHandler = (error: ApiError, _req, res, _next) => {
  const statusCode =
    typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 600
      ? error.statusCode
      : 500;

  const code = error.code ?? (statusCode === 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR");
  const message =
    statusCode === 500 && process.env.NODE_ENV === "production"
      ? "An unexpected error occurred."
      : error.message;

  if (statusCode >= 500) {
    console.error(JSON.stringify({
      level: "error",
      code,
      message: error.message,
    }));
  }

  res.status(statusCode).json({
    error: {
      code,
      message,
    },
  });
};
