import { Router } from "express";
import { IRepository } from "./interface";
import { BrandService } from "./providers";
import { BrandHttpController } from "./infras/controller/http-controller";
import { asyncHandler } from "../../share/middleware/async-handler";
import { validateDto } from "../../share/middleware/validate";
import { BrandCreateDTO, BrandUpdateDTO, BrandListQueryDTO } from "./model";

export const setupBrandHexagon = (repository: IRepository) => {
  const service = new BrandService(repository);
  const c = new BrandHttpController(service);

  const router = Router();

  router.post(
    "/brands",
    validateDto(BrandCreateDTO, "body"),
    asyncHandler(c.createANewBrandAPI)
  );

  router.get(
    "/brands",
    validateDto(BrandListQueryDTO, "query", { skipMissingProperties: true }),
    asyncHandler(c.listBrandAPI)
  );

  router.get("/brands/:id", asyncHandler(c.getDetailBrandAPI));

  router.patch(
    "/brands/:id",
    validateDto(BrandUpdateDTO, "body"),
    asyncHandler(c.updateBrandAPI)
  );

  router.delete("/brands/:id", asyncHandler(c.deleteBrandAPI));

  return router;
};
