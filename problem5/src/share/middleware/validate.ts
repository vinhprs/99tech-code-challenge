import { Request, Response, NextFunction, RequestHandler } from "express";
import { plainToInstance } from "class-transformer";
import { validate, ValidationError as CVError } from "class-validator";
import { ValidationError } from "../model/base-error";

type Source = "body" | "query" | "params";

interface ValidateOptions {
  skipMissingProperties?: boolean;
}

export function validateDto<T extends object>(
  DtoClass: new () => T,
  source: Source = "body",
  options: ValidateOptions = {}
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const dto = plainToInstance(DtoClass, req[source] ?? {}, {
        enableImplicitConversion: true,
      });
      const errors = await validate(dto as object, {
        whitelist: true,
        forbidNonWhitelisted: source === "body",
        skipMissingProperties: options.skipMissingProperties ?? false,
      });

      if (errors.length > 0) {
        return next(new ValidationError("Invalid request", flatten(errors)));
      }

      const bag = (req as RequestWithValidated).validated ?? {};
      bag[source] = dto;
      (req as RequestWithValidated).validated = bag;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function flatten(errors: CVError[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const e of errors) {
    if (e.constraints) out[e.property] = Object.values(e.constraints);
  }
  return out;
}

interface RequestWithValidated extends Request {
  validated?: Partial<Record<Source, unknown>>;
}

export function getValidated<T>(req: Request, source: Source): T {
  const bag = (req as RequestWithValidated).validated;
  if (!bag || !(source in bag)) {
    throw new Error(
      `No validated DTO found for source "${source}". Did you forget to add validateDto() to the route?`
    );
  }
  return bag[source] as T;
}
