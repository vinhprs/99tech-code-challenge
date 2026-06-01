import { ModelStatus } from "../../../share/model/base-model";

export interface Brand {
  id: string;
  name: string;
  logo?: string;
  description?: string;
  status: ModelStatus;
  createdAt: Date;
  updatedAt: Date;
}
