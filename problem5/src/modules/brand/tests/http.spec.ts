import express, { Express } from "express";
import request from "supertest";
import { InMemoryBrandRepository } from "./in-memory-repo";
import { setupBrandHexagon } from "../index";
import {
  errorHandler,
  notFoundHandler,
} from "../../../share/middleware/error-handler";
import { ModelStatus } from "../../../share/model/base-model";

function buildTestApp(repo: InMemoryBrandRepository): Express {
  const app = express();
  app.use(express.json());
  app.use("/v1", setupBrandHexagon(repo));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe("Brand HTTP API", () => {
  let repo: InMemoryBrandRepository;
  let app: Express;

  beforeEach(() => {
    repo = new InMemoryBrandRepository();
    app = buildTestApp(repo);
  });

  // ── POST /v1/brands ────────────────────────────────────────────────────────

  describe("POST /v1/brands", () => {
    it("creates a brand and returns 201 with the brand data", async () => {
      const res = await request(app).post("/v1/brands").send({
        name: "Nike",
        logo: "https://example.com/logo.png",
        description: "Just Do It",
      });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe("Nike");
      expect(res.body.data.id).toBeTruthy();
      expect(res.body.data.status).toBe("active");
    });

    it("returns 400 when name is missing", async () => {
      const res = await request(app)
        .post("/v1/brands")
        .send({ description: "no name" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details).toHaveProperty("name");
    });

    it("returns 400 when name is too short (< 2 chars)", async () => {
      const res = await request(app).post("/v1/brands").send({ name: "X" });

      expect(res.status).toBe(400);
      expect(res.body.error.details.name).toBeDefined();
    });

    it("returns 400 when logo is not a valid URL", async () => {
      const res = await request(app)
        .post("/v1/brands")
        .send({ name: "ValidName", logo: "not-a-url" });

      expect(res.status).toBe(400);
      expect(res.body.error.details.logo).toBeDefined();
    });

    it("returns 409 when a brand with the same name already exists", async () => {
      repo.seed({ id: "existing", name: "Nike" });

      const res = await request(app).post("/v1/brands").send({ name: "Nike" });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("CONFLICT");
    });

    it("rejects extra fields in the body (whitelist)", async () => {
      const res = await request(app)
        .post("/v1/brands")
        .send({ name: "Adidas", hackyField: "should not pass" });

      // class-validator whitelist + forbidNonWhitelisted on body
      expect(res.status).toBe(400);
    });
  });

  // ── GET /v1/brands ─────────────────────────────────────────────────────────

  describe("GET /v1/brands", () => {
    beforeEach(() => {
      repo.seed({ id: "b1", name: "Nike" });
      repo.seed({ id: "b2", name: "Adidas" });
      repo.seed({ id: "b3", name: "Puma", status: ModelStatus.INACTIVE });
    });

    it("returns paginated list with defaults (page=1, limit=10)", async () => {
      const res = await request(app).get("/v1/brands");

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(3);
      expect(res.body.total).toBe(3);
      expect(res.body.page).toBe(1);
    });

    it("filters by name substring", async () => {
      const res = await request(app).get("/v1/brands?name=nik");

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe("Nike");
    });

    it("filters by status", async () => {
      const res = await request(app).get("/v1/brands?status=inactive");

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe("Puma");
    });

    it("does not include soft-deleted brands in the list", async () => {
      repo.seed({
        id: "b4",
        name: "Deleted Brand",
        status: ModelStatus.DELETED,
      });

      const res = await request(app).get("/v1/brands");
      const names = res.body.data.map((b: { name: string }) => b.name);

      expect(names).not.toContain("Deleted Brand");
    });

    it("returns 400 with field error when page is not a number", async () => {
      const res = await request(app).get("/v1/brands?page=abc");

      expect(res.status).toBe(400);
      expect(res.body.error.details.page).toBeDefined();
    });

    it("returns 400 when limit exceeds 100", async () => {
      const res = await request(app).get("/v1/brands?limit=200");

      expect(res.status).toBe(400);
      expect(res.body.error.details.limit).toBeDefined();
    });
  });

  // ── GET /v1/brands/:id ────────────────────────────────────────────────────

  describe("GET /v1/brands/:id", () => {
    it("returns 200 with brand details", async () => {
      repo.seed({ id: "b1", name: "Nike", description: "Just Do It" });

      const res = await request(app).get("/v1/brands/b1");

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe("Nike");
    });

    it("returns 404 for an unknown id", async () => {
      const res = await request(app).get("/v1/brands/does-not-exist");

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    });

    it("returns 404 for a soft-deleted brand", async () => {
      repo.seed({ id: "b1", name: "Gone", status: ModelStatus.DELETED });

      const res = await request(app).get("/v1/brands/b1");

      expect(res.status).toBe(404);
    });
  });

  // ── PATCH /v1/brands/:id ──────────────────────────────────────────────────

  describe("PATCH /v1/brands/:id", () => {
    it("updates and returns the modified brand", async () => {
      repo.seed({ id: "b1", name: "Nike" });

      const res = await request(app)
        .patch("/v1/brands/b1")
        .send({ description: "Updated" });

      expect(res.status).toBe(200);
      expect(res.body.data.description).toBe("Updated");
    });

    it("returns 404 when the brand does not exist", async () => {
      const res = await request(app)
        .patch("/v1/brands/ghost")
        .send({ name: "New" });

      expect(res.status).toBe(404);
    });

    it("returns 409 when renaming to an existing name", async () => {
      repo.seed({ id: "b1", name: "Nike" });
      repo.seed({ id: "b2", name: "Adidas" });

      const res = await request(app)
        .patch("/v1/brands/b1")
        .send({ name: "Adidas" });

      expect(res.status).toBe(409);
    });

    it("returns 400 when status is set to 'deleted' via PATCH", async () => {
      repo.seed({ id: "b1", name: "Nike" });

      const res = await request(app)
        .patch("/v1/brands/b1")
        .send({ status: "deleted" });

      expect(res.status).toBe(400);
    });
  });

  // ── DELETE /v1/brands/:id ─────────────────────────────────────────────────

  describe("DELETE /v1/brands/:id", () => {
    it("soft-deletes the brand and returns 204 with no body", async () => {
      repo.seed({ id: "b1", name: "Nike" });

      const res = await request(app).delete("/v1/brands/b1");

      expect(res.status).toBe(204);
      expect(res.body).toEqual({});

      // Verify it's actually deleted (subsequent GET should 404)
      const check = await request(app).get("/v1/brands/b1");
      expect(check.status).toBe(404);
    });

    it("returns 404 when the brand does not exist", async () => {
      const res = await request(app).delete("/v1/brands/ghost");

      expect(res.status).toBe(404);
    });
  });

  // ── Route not found ────────────────────────────────────────────────────────

  it("returns 404 for an unknown route", async () => {
    const res = await request(app).get("/v1/does-not-exist");
    expect(res.status).toBe(404);
  });
});
