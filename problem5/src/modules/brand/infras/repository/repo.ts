import { Repository, ILike, Not } from "typeorm";
import { ModelStatus } from "../../../../share/model/base-model";
import { PageResult } from "../../../../share/model/paging";
import { Brand, BrandListQueryDTO } from "../../model";
import { IRepository } from "../../interface";
import { BrandEntity } from "./entity";

export class PostgresBrandRepository implements IRepository {
  constructor(private readonly repository: Repository<BrandEntity>) {}

  async get(id: string): Promise<Brand | null> {
    const row = await this.repository.findOne({ where: { id } });
    return row ? toBrand(row) : null;
  }

  async findByName(name: string): Promise<Brand | null> {
    const row = await this.repository.findOne({
      where: { name: ILike(name), status: Not(ModelStatus.DELETED) },
    });
    return row ? toBrand(row) : null;
  }

  async list(q: BrandListQueryDTO): Promise<PageResult<Brand>> {
    const where: Record<string, unknown> = {
      status: Not(ModelStatus.DELETED),
    };

    if (q.name) where.name = ILike(`%${q.name}%`);
    if (q.status && q.status !== ModelStatus.DELETED) where.status = q.status;

    const [rows, total] = await this.repository.findAndCount({
      where,
      take: q.limit,
      skip: (q.page - 1) * q.limit,
      order: { createdAt: "DESC" },
    });

    return { data: rows.map(toBrand), page: q.page, limit: q.limit, total };
  }

  async insert(data: Brand): Promise<void> {
    await this.repository.save(toEntity(data));
  }

  async update(id: string, data: Partial<Brand>): Promise<Brand | null> {
    const result = await this.repository
      .createQueryBuilder()
      .update(BrandEntity)
      .set(stripUndefined(data))
      .where("id = :id AND status <> :deleted", { id, deleted: ModelStatus.DELETED })
      .returning("*")
      .execute();

    const row = (result.raw as BrandEntity[])[0];
    return row ? toBrand(row) : null;
  }

  async softDelete(id: string): Promise<boolean> {
    const result = await this.repository
      .createQueryBuilder()
      .update(BrandEntity)
      .set({ status: ModelStatus.DELETED })
      .where("id = :id AND status <> :deleted", { id, deleted: ModelStatus.DELETED })
      .execute();

    return (result.affected ?? 0) > 0;
  }
}

function toBrand(e: BrandEntity): Brand {
  return {
    id: e.id,
    name: e.name,
    logo: e.logo,
    description: e.description,
    status: e.status,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

function toEntity(b: Brand): BrandEntity {
  const e = new BrandEntity();
  Object.assign(e, b);
  return e;
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj) as (keyof T)[]) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}
