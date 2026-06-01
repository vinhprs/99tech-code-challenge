import { IsNumber, Min, Max, IsOptional } from "class-validator";
import { Type } from "class-transformer";

export class PagingDTO {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit: number = 10;
}

export interface PageResult<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}
