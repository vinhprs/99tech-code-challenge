import { BrandService } from "../providers";
import { IRepository } from "../interface";
import { ModelStatus } from "../../../share/model/base-model";
import { BrandNotFoundError, BrandNameDuplicateError } from "../model/error";
import { Brand } from "../model/model";

function makeBrand(overrides: Partial<Brand> = {}): Brand {
  return {
    id: "brand-001",
    name: "Nike",
    logo: "https://example.com/logo.png",
    description: "Just Do It",
    status: ModelStatus.ACTIVE,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
    ...overrides,
  };
}

function makeRepo(): jest.Mocked<IRepository> {
  return {
    get: jest.fn(),
    findByName: jest.fn(),
    list: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Tests
// ────────────────────────────────────────────────────────────────────────────

describe("BrandService", () => {
  let repo: jest.Mocked<IRepository>;
  let service: BrandService;

  beforeEach(() => {
    repo = makeRepo();
    service = new BrandService(repo);
  });

  // ── createANewBrand ────────────────────────────────────────────────────────

  describe("createANewBrand", () => {
    it("inserts a new brand and returns it", async () => {
      repo.findByName.mockResolvedValue(null);
      repo.insert.mockResolvedValue(undefined);

      const result = await service.createANewBrand({
        name: "Adidas",
        logo: "https://example.com/adidas.png",
      });

      expect(result.name).toBe("Adidas");
      expect(result.status).toBe(ModelStatus.ACTIVE);
      expect(result.id).toBeTruthy();
      expect(repo.insert).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Adidas" }),
      );
    });

    it("rejects with 409 when a brand with the same name already exists", async () => {
      repo.findByName.mockResolvedValue(makeBrand({ name: "Nike" }));

      await expect(service.createANewBrand({ name: "Nike" })).rejects.toThrow(
        BrandNameDuplicateError,
      );
      expect(repo.insert).not.toHaveBeenCalled();
    });

    it("passes logo and description through to the stored brand", async () => {
      repo.findByName.mockResolvedValue(null);
      repo.insert.mockResolvedValue(undefined);

      const result = await service.createANewBrand({
        name: "Puma",
        logo: "https://example.com/puma.png",
        description: "Forever Faster",
      });

      expect(result.logo).toBe("https://example.com/puma.png");
      expect(result.description).toBe("Forever Faster");
    });
  });

  // ── getDetailBrand ─────────────────────────────────────────────────────────

  describe("getDetailBrand", () => {
    it("returns the brand when it exists and is active", async () => {
      const brand = makeBrand();
      repo.get.mockResolvedValue(brand);

      const result = await service.getDetailBrand("brand-001");

      expect(result).toEqual(brand);
    });

    it("throws 404 when the id does not exist", async () => {
      repo.get.mockResolvedValue(null);

      await expect(service.getDetailBrand("missing")).rejects.toThrow(
        BrandNotFoundError,
      );
    });

    it("treats a soft-deleted brand as not found", async () => {
      repo.get.mockResolvedValue(makeBrand({ status: ModelStatus.DELETED }));

      await expect(service.getDetailBrand("brand-001")).rejects.toThrow(
        BrandNotFoundError,
      );
    });
  });

  // ── listBrands ─────────────────────────────────────────────────────────────

  describe("listBrands", () => {
    it("delegates to the repository and returns its result unchanged", async () => {
      const pageResult = {
        data: [makeBrand()],
        page: 1,
        limit: 10,
        total: 1,
      };
      repo.list.mockResolvedValue(pageResult);

      const result = await service.listBrands({ page: 1, limit: 10 });

      expect(result).toBe(pageResult);
      expect(repo.list).toHaveBeenCalledWith({ page: 1, limit: 10 });
    });
  });

  // ── updateBrand ────────────────────────────────────────────────────────────

  describe("updateBrand", () => {
    it("returns the updated brand on success", async () => {
      const updated = makeBrand({ name: "Nike Pro" });
      repo.findByName.mockResolvedValue(null);
      repo.update.mockResolvedValue(updated);

      const result = await service.updateBrand("brand-001", {
        name: "Nike Pro",
      });

      expect(result.name).toBe("Nike Pro");
    });

    it("throws 404 when the brand does not exist (update returns null)", async () => {
      repo.findByName.mockResolvedValue(null);
      repo.update.mockResolvedValue(null);

      await expect(
        service.updateBrand("bad-id", { name: "X" }),
      ).rejects.toThrow(BrandNotFoundError);
    });

    it("throws 409 when renaming to a name owned by a different brand", async () => {
      // findByName returns a DIFFERENT brand with that name
      repo.findByName.mockResolvedValue(makeBrand({ id: "other-brand" }));

      await expect(
        service.updateBrand("brand-001", { name: "Nike" }),
      ).rejects.toThrow(BrandNameDuplicateError);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it("allows renaming to the brand's own current name", async () => {
      // findByName returns the SAME brand — not a conflict
      repo.findByName.mockResolvedValue(makeBrand({ id: "brand-001" }));
      repo.update.mockResolvedValue(makeBrand({ name: "Nike" }));

      await expect(
        service.updateBrand("brand-001", { name: "Nike" }),
      ).resolves.not.toThrow();
    });

    it("skips the name-conflict check when not renaming", async () => {
      repo.update.mockResolvedValue(makeBrand({ description: "new desc" }));

      await service.updateBrand("brand-001", { description: "new desc" });

      expect(repo.findByName).not.toHaveBeenCalled();
    });
  });

  // ── deleteBrand ────────────────────────────────────────────────────────────

  describe("deleteBrand", () => {
    it("soft-deletes successfully", async () => {
      repo.softDelete.mockResolvedValue(true);

      await expect(service.deleteBrand("brand-001")).resolves.toBeUndefined();
      expect(repo.softDelete).toHaveBeenCalledWith("brand-001");
    });

    it("throws 404 when the brand is not found or already deleted", async () => {
      repo.softDelete.mockResolvedValue(false);

      await expect(service.deleteBrand("ghost")).rejects.toThrow(
        BrandNotFoundError,
      );
    });
  });
});
