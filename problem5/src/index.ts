import "reflect-metadata";
import express, { Request, Response } from "express";
import compression from "compression";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

import { env } from "./share/config/env";
import { AppDataSource } from "./share/lib/typeorm";
import { BrandEntity } from "./modules/brand/infras/repository/entity";
import { PostgresBrandRepository } from "./modules/brand/infras/repository/repo";
import { setupBrandHexagon } from "./modules/brand";
import { errorHandler, notFoundHandler } from "./share/middleware/error-handler";

async function main() {
  await AppDataSource.initialize();
  console.log("DB connected");

  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(compression());

  app.use(express.json({ limit: env.jsonBodyLimit }));

  app.use(
    rateLimit({
      windowMs: 60_000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get("/", (_req: Request, res: Response) => res.send("Healthy!"));

  const brandRepository = new PostgresBrandRepository(
    AppDataSource.getRepository(BrandEntity),
  );
  app.use("/v1", setupBrandHexagon(brandRepository));

  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down...`);
    server.close(async () => {
      try {
        await AppDataSource.destroy();
      } finally {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Startup failed:", err);
  process.exit(1);
});
