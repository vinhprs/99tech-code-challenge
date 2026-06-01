import { Request, Response } from "express";
import { IBrandService } from "../../interface";
import { BrandCreateDTO, BrandUpdateDTO, BrandListQueryDTO } from "../../model";
import { getValidated } from "../../../../share/middleware/validate";

export class BrandHttpController {
  constructor(private readonly service: IBrandService) {}

  createANewBrandAPI = async (req: Request, res: Response) => {
    const dto = getValidated<BrandCreateDTO>(req, "body");
    const brand = await this.service.createANewBrand(dto);
    res.status(201).json({ data: brand });
  };

  getDetailBrandAPI = async (req: Request, res: Response) => {
    const brand = await this.service.getDetailBrand(req.params.id);
    res.json({ data: brand });
  };

  updateBrandAPI = async (req: Request, res: Response) => {
    const dto = getValidated<BrandUpdateDTO>(req, "body");
    const brand = await this.service.updateBrand(req.params.id, dto);
    res.json({ data: brand });
  };

  deleteBrandAPI = async (req: Request, res: Response) => {
    await this.service.deleteBrand(req.params.id);
    res.status(204).send();
  };

  listBrandAPI = async (req: Request, res: Response) => {
    const query = getValidated<BrandListQueryDTO>(req, "query");
    const result = await this.service.listBrands(query);
    res.json(result);
  };
}
