import {
  IsString,
  IsUrl,
  IsEnum,
  IsOptional,
  IsNumber,
  MinLength,
  MaxLength,
  Min,
  Max,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { ModelStatus } from "../../../share/model/base-model";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class BrandCreateDTO {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: "name must be at least 2 characters" })
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  logo?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(10_000)
  description?: string;
}

export class BrandUpdateDTO {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  logo?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(10_000)
  description?: string;

  @IsOptional()
  @IsEnum([ModelStatus.ACTIVE, ModelStatus.INACTIVE], {
    message: "status must be 'active' or 'inactive'",
  })
  status?: ModelStatus;
}

export class BrandListQueryDTO {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEnum(ModelStatus)
  status?: ModelStatus;
}
