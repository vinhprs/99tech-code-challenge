import { PageResult } from "../../../share/model/paging";
import { Brand, BrandCreateDTO, BrandUpdateDTO, BrandListQueryDTO } from "../model";

export interface IBrandService {
  createANewBrand(data: BrandCreateDTO): Promise<Brand>;
  getDetailBrand(id: string): Promise<Brand>;
  listBrands(query: BrandListQueryDTO): Promise<PageResult<Brand>>;
  updateBrand(id: string, data: BrandUpdateDTO): Promise<Brand>;
  deleteBrand(id: string): Promise<void>;
}

export interface IRepository extends IQueryRepository, ICommandRepository {}

export interface IQueryRepository {
  get(id: string): Promise<Brand | null>;
  findByName(name: string): Promise<Brand | null>;
  list(query: BrandListQueryDTO): Promise<PageResult<Brand>>;
}

export interface ICommandRepository {
  insert(data: Brand): Promise<void>;
  update(id: string, data: Partial<Brand>): Promise<Brand | null>;
  softDelete(id: string): Promise<boolean>;
}
