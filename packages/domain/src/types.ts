export type ItemResult = "qualified" | "unqualified";
export type DeviceResult = ItemResult;

export interface TestDetailInput {
  readonly itemCode: string;
  readonly grade: string;
  readonly targetPoint: number;
  readonly lowerBound: number;
  readonly upperBound: number;
  readonly measuredValue: number;
}

export interface TestDetailSnapshot extends TestDetailInput {
  readonly result: ItemResult;
}

export interface DeviceInput {
  readonly productNo: string;
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly origin?: string;
  readonly productionDate?: Date;
  readonly inspectionAt: Date;
  readonly updatedAt?: Date;
  readonly details: readonly TestDetailInput[];
}

export type DeviceUpdateInput = Omit<DeviceInput, "productNo">;

export interface DeviceSnapshot {
  readonly productNo: string;
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly origin?: string;
  readonly productionDate?: Date;
  readonly inspectionAt: Date;
  readonly updatedAt: Date;
  readonly details: readonly TestDetailSnapshot[];
  readonly result: DeviceResult;
}
