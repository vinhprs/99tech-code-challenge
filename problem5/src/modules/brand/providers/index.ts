import { v7 as uuidv7 } from "uuid";
import { ModelStatus } from "../../../share/model/base-model";
import { PageResult } from "../../../share/model/paging";
import { IBrandService, IRepository } from "../interface";
import { Brand, BrandCreateDTO, BrandUpdateDTO, BrandListQueryDTO } from "../model";
import { BrandNotFoundError, BrandNameDuplicateError } from "../model/error";

export class BrandService implements IBrandService {
  constructor(private readonly repository: IRepository) {}

  async createANewBrand(data: BrandCreateDTO): Promise<Brand> {
    const existing = await this.repository.findByName(data.name);
    if (existing) throw new BrandNameDuplicateError(data.name);

    const brand: Brand = {
      id: uuidv7(),
      name: data.name,
      logo: data.logo,
      description: data.description,
      status: ModelStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await this.repository.insert(brand);
    return brand;
  }

  async getDetailBrand(id: string): Promise<Brand> {
    const brand = await this.repository.get(id);
    if (!brand || brand.status === ModelStatus.DELETED) {
      throw new BrandNotFoundError();
    }
    return brand;
  }

  async listBrands(query: BrandListQueryDTO): Promise<PageResult<Brand>> {
    return this.repository.list(query);
  }

  async updateBrand(id: string, data: BrandUpdateDTO): Promise<Brand> {
    if (data.name) {
      const sameName = await this.repository.findByName(data.name);
      if (sameName && sameName.id !== id) {
        throw new BrandNameDuplicateError(data.name);
      }
    }

    const updated = await this.repository.update(id, data);
    if (!updated) throw new BrandNotFoundError();
    return updated;
  }

  async deleteBrand(id: string): Promise<void> {
    const ok = await this.repository.softDelete(id);
    if (!ok) throw new BrandNotFoundError();
  }
}
