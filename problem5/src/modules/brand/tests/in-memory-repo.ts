import { ModelStatus } from "../../../share/model/base-model";
import { PageResult } from "../../../share/model/paging";
import { IRepository } from "../interface";
import { Brand, BrandListQueryDTO } from "../model";

export class InMemoryBrandRepository implements IRepository {
  private store = new Map<string, Brand>();

  seed(brand: Partial<Brand> & Pick<Brand, "id" | "name">): Brand {
    const full: Brand = {
      logo: undefined,
      description: undefined,
      status: ModelStatus.ACTIVE,
      createdAt: new Date("2024-01-01T00:00:00Z"),
      updatedAt: new Date("2024-01-01T00:00:00Z"),
      ...brand,
    };
    this.store.set(full.id, full);
    return full;
  }

  clear() {
    this.store.clear();
  }

  async get(id: string): Promise<Brand | null> {
    return this.store.get(id) ?? null;
  }

  async findByName(name: string): Promise<Brand | null> {
    const lower = name.toLowerCase();
    for (const b of this.store.values()) {
      if (b.name.toLowerCase() === lower && b.status !== ModelStatus.DELETED) {
        return b;
      }
    }
    return null;
  }

  async list(q: BrandListQueryDTO): Promise<PageResult<Brand>> {
    let rows = [...this.store.values()].filter(
      (b) => b.status !== ModelStatus.DELETED,
    );

    if (q.name) {
      const lower = q.name.toLowerCase();
      rows = rows.filter((b) => b.name.toLowerCase().includes(lower));
    }
    if (q.status) {
      rows = rows.filter((b) => b.status === q.status);
    }

    // Newest first — mirrors the DB repo ORDER BY createdAt DESC
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = rows.length;
    const page = q.page ?? 1;
    const limit = q.limit ?? 10;
    const data = rows.slice((page - 1) * limit, page * limit);

    return { data, page, limit, total };
  }

  async insert(brand: Brand): Promise<void> {
    this.store.set(brand.id, { ...brand });
  }

  async update(id: string, data: Partial<Brand>): Promise<Brand | null> {
    const existing = this.store.get(id);
    if (!existing || existing.status === ModelStatus.DELETED) return null;

    const updated: Brand = {
      ...existing,
      ...stripUndefined(data),
      updatedAt: new Date(),
    };
    this.store.set(id, updated);
    return updated;
  }

  async softDelete(id: string): Promise<boolean> {
    const existing = this.store.get(id);
    if (!existing || existing.status === ModelStatus.DELETED) return false;

    this.store.set(id, { ...existing, status: ModelStatus.DELETED });
    return true;
  }
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj) as (keyof T)[]) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}
