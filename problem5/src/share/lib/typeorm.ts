import { DataSource } from "typeorm";
import { BrandEntity } from "../../modules/brand/infras/repository/entity";
import { env } from "../config/env";

export const AppDataSource = new DataSource({
  type: "postgres",
  host: env.db.host,
  port: env.db.port,
  username: env.db.user,
  password: env.db.password,
  database: env.db.name,
  entities: [BrandEntity],
  synchronize: false,
  logging: env.isProd ? false : ["error"],
  extra: {
    max: 20,
    min: 2,
    idleTimeoutMillis: 60000,
    connectionTimeoutMillis: 30000,
  },
});
