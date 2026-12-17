import type {
  DeviceInput,
  DeviceRepository,
  DeviceResult,
  DeviceSnapshot,
  TestDetailInput,
} from "@software-final/domain";

export type SaveDeviceInput = Omit<DeviceInput, "updatedAt">;

export type DeviceListSortBy = "productNo" | "inspectionAt" | "updatedAt";
export type DeviceListSortOrder = "asc" | "desc";

export interface DeviceListQuery {
  readonly productNo?: string;
  readonly search?: string;
  readonly manufacturer?: string;
  readonly result?: DeviceResult;
  readonly inspectionAtFrom?: Date;
  readonly inspectionAtTo?: Date;
  readonly sortBy?: DeviceListSortBy;
  readonly sortOrder?: DeviceListSortOrder;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface DeviceListItem {
  readonly productNo: string;
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly inspectionAt: Date;
  readonly updatedAt: Date;
  readonly result: DeviceResult;
}

export interface DeviceListPage {
  readonly items: readonly DeviceListItem[];
  readonly devices: readonly DeviceListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface DeviceQueryPort {
  list(query?: DeviceListQuery): Promise<readonly DeviceSnapshot[]>;
  listPage?(query?: DeviceListQuery): Promise<DeviceListPage>;
}

export interface ClockPort {
  now(): Date;
}

export interface ApplicationPorts {
  readonly deviceRepository: DeviceRepository;
  readonly deviceQuery: DeviceQueryPort;
  readonly clock?: ClockPort;
}

export interface CreateOrUpdateDeviceOutput {
  readonly action: "created" | "updated";
  readonly device: DeviceSnapshot;
}

export interface DeleteDeviceOutput {
  readonly productNo: string;
  readonly deleted: true;
}

export interface StatisticsInput {
  readonly manufacturer?: string;
  readonly inspectionAtFrom?: Date;
  readonly inspectionAtTo?: Date;
  readonly workloadMonth?: YearMonth;
}

export interface StatisticsOutput {
  readonly totalDevices: number;
  readonly qualifiedDevices: number;
  readonly unqualifiedDevices: number;
  readonly qualificationRate: number;
  readonly monthlyWorkload: number;
  readonly manufacturerRates: readonly ManufacturerRate[];
}

export interface ManufacturerRate {
  readonly manufacturer: string;
  readonly totalDevices: number;
  readonly qualifiedDevices: number;
  readonly qualificationRate: number;
}

export interface YearMonth {
  readonly year: number;
  readonly month: number;
}

export interface ReportOutput {
  readonly generatedAt: Date;
  readonly productNo: string;
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly origin?: string;
  readonly productionDate?: Date;
  readonly inspectionAt: Date;
  readonly updatedAt: Date;
  readonly details: readonly TestDetailInputWithResult[];
  readonly result: DeviceResult;
}

export interface TestDetailInputWithResult extends TestDetailInput {
  readonly result: "qualified" | "unqualified";
}

export interface ImportDeviceRow {
  readonly rowNumber: number;
  readonly productNo: string;
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly origin?: string;
  readonly productionDate?: Date;
  readonly inspectionAt: Date;
  readonly detail: TestDetailInput;
}

export interface ImportDeviceSuccess {
  readonly productNo: string;
  readonly action: "created" | "updated";
  readonly device: DeviceSnapshot;
}

export interface ImportDeviceError {
  readonly productNo?: string;
  readonly rowNumbers: readonly number[];
  readonly message: string;
}

export interface ImportDevicesOutput {
  readonly successes: readonly ImportDeviceSuccess[];
  readonly errors: readonly ImportDeviceError[];
}
