import { ConflictError, NotFoundError } from "../../../share/model/base-error";

export class BrandNotFoundError extends NotFoundError {
  constructor() {
    super("Brand not found");
  }
}

export class BrandNameDuplicateError extends ConflictError {
  constructor(name: string) {
    super(`Brand name "${name}" already exists`);
  }
}
