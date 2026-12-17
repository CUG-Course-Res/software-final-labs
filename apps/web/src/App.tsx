import { useCallback, useEffect, useMemo, useState } from "react";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

type ApiStatus = "checking" | "available" | "unavailable";
type DeviceResult = "qualified" | "unqualified";
type Route =
  | { kind: "list" }
  | { kind: "new" }
  | { kind: "detail"; productNo: string };
type SortBy = "productNo" | "inspectionAt" | "updatedAt";
type SortOrder = "asc" | "desc";

interface TestDetail {
  itemCode: string;
  grade: string;
  targetPoint: number;
  lowerBound: number;
  upperBound: number;
  measuredValue: number;
  result: DeviceResult;
}

interface DeviceSnapshot {
  productNo: string;
  productName?: string;
  manufacturer?: string;
  model?: string;
  origin?: string;
  productionDate?: string;
  inspectionAt: string;
  updatedAt: string;
  details: TestDetail[];
  result: DeviceResult;
}

interface DeviceListItem {
  productNo: string;
  productName?: string;
  manufacturer?: string;
  model?: string;
  inspectionAt: string;
  updatedAt: string;
  result: DeviceResult;
}

interface DeviceListResponse {
  items?: DeviceListItem[];
  devices?: DeviceListItem[];
  total?: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
}

interface Report extends DeviceSnapshot {
  generatedAt: string;
}

interface DetailForm {
  itemCode: string;
  grade: string;
  targetPoint: string;
  lowerBound: string;
  upperBound: string;
  measuredValue: string;
}

interface DeviceForm {
  productNo: string;
  productName: string;
  manufacturer: string;
  model: string;
  origin: string;
  productionDate: string;
  inspectionAt: string;
  details: DetailForm[];
}

interface Statistics {
  totalDevices: number;
  qualifiedDevices: number;
  unqualifiedDevices: number;
  qualificationRate: number;
  monthlyWorkload: number;
  manufacturerRates?: ManufacturerRate[];
}

interface ManufacturerRate {
  manufacturer: string;
  totalDevices: number;
  qualifiedDevices: number;
  qualificationRate: number;
}

interface StatisticsFilters {
  manufacturer: string;
  inspectionAtFrom: string;
  inspectionAtTo: string;
  workloadMonth: string;
}

interface ListFilters {
  search: string;
  manufacturer: string;
  result: "" | DeviceResult;
  sortBy: SortBy;
  sortOrder: SortOrder;
  page: number;
  pageSize: number;
}

interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface ImportResult {
  successes: Array<{ productNo: string; action: "created" | "updated" }>;
  errors: Array<{
    productNo?: string;
    rowNumber?: number;
    rowNumbers?: number[];
    field?: string;
    message: string;
  }>;
}

const numberFields = [
  "targetPoint",
  "lowerBound",
  "upperBound",
  "measuredValue",
] as const;

const defaultListFilters: ListFilters = {
  search: "",
  manufacturer: "",
  result: "",
  sortBy: "updatedAt",
  sortOrder: "desc",
  page: 1,
  pageSize: 20,
};

const emptyPageMeta: PageMeta = {
  page: 1,
  pageSize: 20,
  total: 0,
  totalPages: 1,
};

function emptyDetail(itemCode = "PT1"): DetailForm {
  return {
    itemCode,
    grade: "",
    targetPoint: "",
    lowerBound: "",
    upperBound: "",
    measuredValue: "",
  };
}

function emptyForm(): DeviceForm {
  return {
    productNo: "",
    productName: "",
    manufacturer: "",
    model: "",
    origin: "",
    productionDate: "",
    inspectionAt: toDateTimeInput(new Date()),
    details: [emptyDetail()],
  };
}

function parseRoute(pathname: string): Route {
  const segments = pathname
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean);

  if (segments[0] !== "devices") {
    return { kind: "list" };
  }
  if (segments[1] === "new") {
    return { kind: "new" };
  }
  if (segments[1]) {
    return { kind: "detail", productNo: decodeURIComponent(segments[1]) };
  }
  return { kind: "list" };
}

function useAppRoute(): [Route, (path: string) => void] {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));

  useEffect(() => {
    const handlePopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, "", path);
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  return [route, navigate];
}

function toDateTimeInput(value: Date): string {
  const offset = value.getTimezoneOffset();
  const local = new Date(value.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function toDateInput(value?: string): string {
  return value ? value.slice(0, 10) : "";
}

function toMonthInput(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function fromDevice(device: DeviceSnapshot): DeviceForm {
  return {
    productNo: device.productNo,
    productName: device.productName ?? "",
    manufacturer: device.manufacturer ?? "",
    model: device.model ?? "",
    origin: device.origin ?? "",
    productionDate: toDateInput(device.productionDate),
    inspectionAt: toDateTimeInput(new Date(device.inspectionAt)),
    details: device.details.map((detail) => ({
      itemCode: detail.itemCode,
      grade: detail.grade,
      targetPoint: String(detail.targetPoint),
      lowerBound: String(detail.lowerBound),
      upperBound: String(detail.upperBound),
      measuredValue: String(detail.measuredValue),
    })),
  };
}

function toNumber(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${label}必须填写有效数字。`);
  }
  return parsed;
}

function toPayload(form: DeviceForm) {
  if (!form.productNo.trim()) {
    throw new Error("产品编号不能为空。");
  }
  if (!form.inspectionAt) {
    throw new Error("检测时间不能为空。");
  }
  if (form.details.length === 0) {
    throw new Error("至少添加一个实验项目。");
  }

  return {
    productNo: form.productNo.trim(),
    productName: optionalText(form.productName),
    manufacturer: optionalText(form.manufacturer),
    model: optionalText(form.model),
    origin: optionalText(form.origin),
    productionDate: form.productionDate || undefined,
    inspectionAt: new Date(form.inspectionAt).toISOString(),
    details: form.details.map((detail, index) => {
      if (!detail.itemCode.trim()) {
        throw new Error(`第 ${index + 1} 个实验项目的项目编号不能为空。`);
      }
      if (!detail.grade.trim()) {
        throw new Error(`第 ${index + 1} 个实验项目的档位不能为空。`);
      }
      return {
        itemCode: detail.itemCode.trim(),
        grade: detail.grade.trim(),
        targetPoint: toNumber(detail.targetPoint, `第 ${index + 1} 个实验项目的目标点`),
        lowerBound: toNumber(detail.lowerBound, `第 ${index + 1} 个实验项目的下限`),
        upperBound: toNumber(detail.upperBound, `第 ${index + 1} 个实验项目的上限`),
        measuredValue: toNumber(
          detail.measuredValue,
          `第 ${index + 1} 个实验项目的实测值`,
        ),
      };
    }),
  };
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function formatDate(value?: string): string {
  if (!value) return "未填写";
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDateOnly(value?: string): string {
  if (!value) return "未填写";
  return new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function toStatisticsBoundary(value: string, endOfDay: boolean): string | undefined {
  if (!value) return undefined;
  const localValue = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}`,
  );
  return Number.isNaN(localValue.getTime()) ? undefined : localValue.toISOString();
}

function parseWorkloadMonth(value: string): { year: number; month: number } | undefined {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year, month } : undefined;
}

function resultLabel(result?: DeviceResult): string {
  if (result === "qualified") return "合格";
  if (result === "unqualified") return "不合格";
  return "未判定";
}

function resultClass(result?: DeviceResult): string {
  if (result === "qualified") return "result-qualified";
  if (result === "unqualified") return "result-unqualified";
  return "result-unknown";
}

function formatQualificationRate(statistics: Statistics | null): string {
  if (!statistics) return "—";
  if (statistics.totalDevices === 0) return "无数据";
  return `${(statistics.qualificationRate * 100).toFixed(1)}%`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, init);
  const body = (await response.json().catch(() => undefined)) as
    | { error?: { message?: string } }
    | T
    | undefined;

  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? body.error?.message
        : undefined;
    throw new Error(message ?? `请求失败（${response.status}）。`);
  }

  return body as T;
}

function App() {
  const [route, navigate] = useAppRoute();
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [devices, setDevices] = useState<DeviceListItem[]>([]);
  const [pageMeta, setPageMeta] = useState<PageMeta>(emptyPageMeta);
  const [listFilters, setListFilters] = useState<ListFilters>(defaultListFilters);
  const [listDraft, setListDraft] = useState<ListFilters>(defaultListFilters);
  const [device, setDevice] = useState<DeviceSnapshot | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [form, setForm] = useState<DeviceForm>(emptyForm);
  const [report, setReport] = useState<Report | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [statisticsFilters, setStatisticsFilters] = useState<StatisticsFilters>(() => ({
    manufacturer: "",
    inspectionAtFrom: "",
    inspectionAtTo: "",
    workloadMonth: toMonthInput(new Date()),
  }));
  const [statisticsLoading, setStatisticsLoading] = useState(false);
  const [statisticsError, setStatisticsError] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const loadDevices = useCallback(async (filters: ListFilters) => {
    const query = new URLSearchParams();
    if (filters.search.trim()) query.set("search", filters.search.trim());
    if (filters.manufacturer.trim()) {
      query.set("manufacturer", filters.manufacturer.trim());
    }
    if (filters.result) query.set("result", filters.result);
    query.set("sortBy", filters.sortBy);
    query.set("sortOrder", filters.sortOrder);
    query.set("page", String(filters.page));
    query.set("pageSize", String(filters.pageSize));

    const result = await request<DeviceListResponse>(`/api/devices?${query}`);
    const items = result.items ?? result.devices ?? [];
    const total = result.total ?? items.length;
    const page = result.page ?? filters.page;
    const pageSize = result.pageSize ?? filters.pageSize;

    setDevices(items);
    setPageMeta({
      page,
      pageSize,
      total,
      totalPages: result.totalPages ?? Math.max(1, Math.ceil(total / pageSize)),
    });
    return items;
  }, []);

  const loadDevice = useCallback(async (productNo: string) => {
    return request<DeviceSnapshot>(
      `/api/devices/${encodeURIComponent(productNo)}`,
    );
  }, []);

  const loadStatistics = useCallback(async () => {
    setStatisticsLoading(true);
    setStatisticsError("");
    try {
      const query = new URLSearchParams();
      const manufacturer = statisticsFilters.manufacturer.trim();
      const inspectionAtFrom = toStatisticsBoundary(
        statisticsFilters.inspectionAtFrom,
        false,
      );
      const inspectionAtTo = toStatisticsBoundary(
        statisticsFilters.inspectionAtTo,
        true,
      );
      const workloadMonth = parseWorkloadMonth(statisticsFilters.workloadMonth);

      if (
        statisticsFilters.inspectionAtFrom &&
        statisticsFilters.inspectionAtTo &&
        statisticsFilters.inspectionAtFrom > statisticsFilters.inspectionAtTo
      ) {
        throw new Error("检测开始日期不能晚于结束日期。");
      }
      if (manufacturer) query.set("manufacturer", manufacturer);
      if (inspectionAtFrom) query.set("inspectionAtFrom", inspectionAtFrom);
      if (inspectionAtTo) query.set("inspectionAtTo", inspectionAtTo);
      if (workloadMonth) {
        query.set("workloadYear", String(workloadMonth.year));
        query.set("workloadMonth", String(workloadMonth.month));
      }

      const queryString = query.toString();
      const result = await request<Statistics>(
        queryString ? `/api/statistics?${queryString}` : "/api/statistics",
      );
      setStatistics({
        ...result,
        manufacturerRates: result.manufacturerRates ?? [],
      });
    } catch (statisticsLoadError) {
      setStatisticsError(getErrorMessage(statisticsLoadError));
      throw statisticsLoadError;
    } finally {
      setStatisticsLoading(false);
    }
  }, [statisticsFilters]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/health`, { signal: controller.signal })
      .then((response) => setApiStatus(response.ok ? "available" : "unavailable"))
      .catch(() => setApiStatus("unavailable"));
    void loadStatistics().catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (route.kind !== "list") return;
    setBusy("list");
    setError("");
    void loadDevices(listFilters)
      .catch((loadError) => setError(getErrorMessage(loadError)))
      .finally(() => setBusy(""));
  }, [listFilters, loadDevices, route.kind]);

  useEffect(() => {
    if (route.kind === "new") {
      setDevice(null);
      setForm(emptyForm());
      setReport(null);
      setDetailLoading(false);
      return;
    }
    if (route.kind !== "detail") return;

    let cancelled = false;
    setDetailLoading(true);
    setError("");
    void loadDevice(route.productNo)
      .then((loadedDevice) => {
        if (cancelled) return;
        setDevice(loadedDevice);
        setForm(fromDevice(loadedDevice));
        setReport(null);
      })
      .catch((loadError) => {
        if (!cancelled) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadDevice, route]);

  async function refreshStatistics() {
    setNotice("");
    setError("");
    try {
      await loadStatistics();
      setNotice("统计数据已刷新。");
    } catch {
      // The statistics panel displays the actionable error message.
    }
  }

  async function refresh() {
    setBusy("refresh");
    setError("");
    try {
      if (route.kind === "list") {
        await loadDevices(listFilters);
      } else if (route.kind === "detail") {
        const loadedDevice = await loadDevice(route.productNo);
        setDevice(loadedDevice);
        setForm(fromDevice(loadedDevice));
        setReport(null);
      }
      await loadStatistics();
      setNotice("数据已刷新。");
    } catch (refreshError) {
      setError(getErrorMessage(refreshError));
    } finally {
      setBusy("");
    }
  }

  function openDevice(productNo: string) {
    setError("");
    setNotice("");
    navigate(`/devices/${encodeURIComponent(productNo)}`);
  }

  function startNew() {
    setError("");
    setNotice("");
    setImportResult(null);
    navigate("/devices/new");
  }

  function goToList() {
    setError("");
    setNotice("");
    navigate("/devices");
  }

  function updateForm(field: keyof Omit<DeviceForm, "details">, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateDetail(index: number, field: keyof DetailForm, value: string) {
    setForm((current) => ({
      ...current,
      details: current.details.map((detail, detailIndex) =>
        detailIndex === index ? { ...detail, [field]: value } : detail,
      ),
    }));
  }

  function addDetail() {
    setForm((current) => ({
      ...current,
      details: [...current.details, emptyDetail(`项目${current.details.length + 1}`)],
    }));
  }

  function removeDetail(index: number) {
    setForm((current) => ({
      ...current,
      details:
        current.details.length === 1
          ? current.details
          : current.details.filter((_, detailIndex) => detailIndex !== index),
    }));
  }

  async function saveDevice() {
    setBusy("save");
    setError("");
    setNotice("");
    try {
      const payload = toPayload(form);
      const isEditing = route.kind === "detail";
      const productNo = isEditing ? route.productNo : payload.productNo;
      const result = await request<{
        action: "created" | "updated";
        device: DeviceSnapshot;
      }>(isEditing ? `/api/devices/${encodeURIComponent(productNo)}` : "/api/devices", {
        method: isEditing ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, productNo }),
      });

      setDevice(result.device);
      setForm(fromDevice(result.device));
      setReport(null);
      setNotice(result.action === "created" ? "设备已保存。" : "设备当前数据已更新。");
      await loadStatistics();
      if (!isEditing) {
        navigate(`/devices/${encodeURIComponent(result.device.productNo)}`);
      }
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy("");
    }
  }

  async function deleteDevice() {
    const productNo = device?.productNo ?? (route.kind === "detail" ? route.productNo : "");
    if (!productNo) return;
    if (!window.confirm(`确定删除设备 ${productNo} 及其当前实验数据吗？`)) return;

    setBusy("delete");
    setError("");
    try {
      await request(`/api/devices/${encodeURIComponent(productNo)}`, {
        method: "DELETE",
      });
      setDevice(null);
      setReport(null);
      setNotice("设备及其当前实验数据已删除。");
      navigate("/devices");
      await loadStatistics();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy("");
    }
  }

  async function loadReport() {
    const productNo = device?.productNo ?? form.productNo.trim();
    if (!productNo) {
      setError("请先选择或保存一台设备。");
      return;
    }
    setBusy("report");
    setError("");
    try {
      const result = await request<Report>(
        `/api/devices/${encodeURIComponent(productNo)}/report`,
      );
      setReport(result);
      setNotice("报告数据已载入。");
    } catch (reportError) {
      setError(getErrorMessage(reportError));
    } finally {
      setBusy("");
    }
  }

  async function importFile(file: File) {
    setBusy("import");
    setError("");
    setNotice("");
    setImportResult(null);
    const body = new FormData();
    body.append("file", file);
    try {
      const result = await request<ImportResult>("/api/import", {
        method: "POST",
        body,
      });
      setImportResult(result);
      if (route.kind !== "list") {
        navigate("/devices");
      } else {
        await loadDevices(listFilters);
      }
      await loadStatistics();
      setNotice(`导入完成：${result.successes.length} 台成功，${result.errors.length} 条错误。`);
    } catch (importError) {
      setError(getErrorMessage(importError));
    } finally {
      setBusy("");
    }
  }

  const workloadLabel = statisticsFilters.workloadMonth
    ? `${statisticsFilters.workloadMonth.replace("-", " 年 ")} 月工作量`
    : "月度工作量";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            检
          </div>
          <div>
            <p className="brand-kicker">Software Final</p>
            <h1>检定信息管理工作台</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="api-indicator" data-status={apiStatus}>
            <span className="status-dot" />
            {apiStatus === "checking"
              ? "API 检查中"
              : apiStatus === "available"
                ? "API 已连接"
                : "API 未连接"}
          </span>
          <button className="button button-quiet" type="button" onClick={() => void refresh()}>
            {busy === "refresh" ? "刷新中..." : "刷新数据"}
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className="feedback-stack" aria-live="polite">
          {error && <div className="feedback feedback-error">{error}</div>}
          {notice && <div className="feedback feedback-success">{notice}</div>}
        </div>

        {route.kind === "list" ? (
          <DeviceListPage
            devices={devices}
            pageMeta={pageMeta}
            listDraft={listDraft}
            busy={busy}
            importResult={importResult}
            onDraftChange={setListDraft}
            onApply={(nextFilters) => setListFilters({ ...nextFilters, page: 1 })}
            onReset={() => {
              setListDraft(defaultListFilters);
              setListFilters(defaultListFilters);
            }}
            onPageChange={(page) => {
              setListFilters((current) => ({ ...current, page }));
              setListDraft((current) => ({ ...current, page }));
            }}
            onOpen={openDevice}
            onNew={startNew}
            onImport={importFile}
          >
            <SummaryRow
              statistics={statistics}
              workloadLabel={workloadLabel}
            />
            <StatisticsPanel
              filters={statisticsFilters}
              statistics={statistics}
              loading={statisticsLoading}
              error={statisticsError}
              onChange={setStatisticsFilters}
              onRefresh={() => void refreshStatistics()}
            />
          </DeviceListPage>
        ) : (
          <DeviceDetailPage
            isEditing={route.kind === "detail"}
            loading={detailLoading}
            device={device}
            form={form}
            report={report}
            busy={busy}
            onBack={goToList}
            onNew={startNew}
            onSave={() => void saveDevice()}
            onDelete={() => void deleteDevice()}
            onReport={() => void loadReport()}
            onPrint={() => window.print()}
            onFormChange={updateForm}
            onDetailChange={updateDetail}
            onAddDetail={addDetail}
            onRemoveDetail={removeDetail}
          />
        )}
      </main>
    </div>
  );
}

function DeviceListPage({
  devices,
  pageMeta,
  listDraft,
  busy,
  importResult,
  onDraftChange,
  onApply,
  onReset,
  onPageChange,
  onOpen,
  onNew,
  onImport,
  children,
}: {
  devices: DeviceListItem[];
  pageMeta: PageMeta;
  listDraft: ListFilters;
  busy: string;
  importResult: ImportResult | null;
  onDraftChange: (filters: ListFilters) => void;
  onApply: (filters: ListFilters) => void;
  onReset: () => void;
  onPageChange: (page: number) => void;
  onOpen: (productNo: string) => void;
  onNew: () => void;
  onImport: (file: File) => void;
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <section className="device-list-page">
        <div className="page-heading">
          <div>
            <p className="section-eyebrow">Device Records</p>
            <h2>设备记录</h2>
            <p>按条件定位设备，进入详情页查看或维护完整检定数据。</p>
          </div>
          <button className="button button-primary" type="button" onClick={onNew}>
            新建设备
          </button>
        </div>

        <section className="panel list-panel">
          <form
            className="filter-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              onApply(listDraft);
            }}
          >
            <label className="search-field filter-search">
              <span aria-hidden="true">⌕</span>
              <span className="sr-only">搜索设备</span>
              <input
                value={listDraft.search}
                onChange={(event) =>
                  onDraftChange({ ...listDraft, search: event.target.value })
                }
                placeholder="搜索编号、名称、厂商或型号"
              />
            </label>
            <label className="field compact-field">
              <span>厂商</span>
              <input
                value={listDraft.manufacturer}
                onChange={(event) =>
                  onDraftChange({ ...listDraft, manufacturer: event.target.value })
                }
                placeholder="全部厂商"
              />
            </label>
            <label className="field compact-field">
              <span>结果</span>
              <select
                value={listDraft.result}
                onChange={(event) =>
                  onDraftChange({
                    ...listDraft,
                    result: event.target.value as "" | DeviceResult,
                  })
                }
              >
                <option value="">全部结果</option>
                <option value="qualified">合格</option>
                <option value="unqualified">不合格</option>
              </select>
            </label>
            <label className="field compact-field">
              <span>排序</span>
              <select
                value={`${listDraft.sortBy}:${listDraft.sortOrder}`}
                onChange={(event) => {
                  const [sortBy, sortOrder] = event.target.value.split(":") as [
                    SortBy,
                    SortOrder,
                  ];
                  onDraftChange({ ...listDraft, sortBy, sortOrder });
                }}
              >
                <option value="updatedAt:desc">最近更新</option>
                <option value="updatedAt:asc">最早更新</option>
                <option value="inspectionAt:desc">最近检测</option>
                <option value="inspectionAt:asc">最早检测</option>
                <option value="productNo:asc">编号升序</option>
                <option value="productNo:desc">编号降序</option>
              </select>
            </label>
            <label className="field compact-field page-size-field">
              <span>每页</span>
              <select
                value={listDraft.pageSize}
                onChange={(event) =>
                  onDraftChange({
                    ...listDraft,
                    pageSize: Number(event.target.value),
                  })
                }
              >
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
            <div className="filter-actions">
              <button className="button button-primary" type="submit" disabled={busy === "list"}>
                {busy === "list" ? "查询中..." : "查询"}
              </button>
              <button className="button button-outline" type="button" onClick={onReset}>
                重置
              </button>
            </div>
          </form>

          <div className="list-summary">
            <span>
              共 <strong>{pageMeta.total}</strong> 台设备
            </span>
            <span className="muted-text">
              第 {pageMeta.page} / {pageMeta.totalPages} 页
            </span>
          </div>

          <div className="device-table-wrap">
            <table className="device-table">
              <thead>
                <tr>
                  <th>产品编号</th>
                  <th>设备信息</th>
                  <th>检测时间</th>
                  <th>最近更新</th>
                  <th>整机结果</th>
                  <th>
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="empty-list">
                        <strong>{pageMeta.total === 0 ? "还没有设备记录" : "没有匹配记录"}</strong>
                        <span>
                          {pageMeta.total === 0
                            ? "新建设备或导入 CSV / Excel 后，记录会显示在这里。"
                            : "请调整搜索关键词或筛选条件。"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  devices.map((currentDevice) => (
                    <tr key={currentDevice.productNo}>
                      <td>
                        <button
                          className="table-link"
                          type="button"
                          onClick={() => onOpen(currentDevice.productNo)}
                        >
                          {currentDevice.productNo}
                        </button>
                      </td>
                      <td>
                        <div className="device-table-main">
                          <strong>{currentDevice.productName || "未填写设备名称"}</strong>
                          <span>
                            {currentDevice.manufacturer || "未填写厂商"} ·{" "}
                            {currentDevice.model || "未填写型号"}
                          </span>
                        </div>
                      </td>
                      <td>{formatDate(currentDevice.inspectionAt)}</td>
                      <td>{formatDate(currentDevice.updatedAt)}</td>
                      <td>
                        <span className={`result-pill ${resultClass(currentDevice.result)}`}>
                          {resultLabel(currentDevice.result)}
                        </span>
                      </td>
                      <td className="table-action-cell">
                        <button
                          className="button button-outline button-small"
                          type="button"
                          onClick={() => onOpen(currentDevice.productNo)}
                        >
                          查看详情
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination page={pageMeta.page} totalPages={pageMeta.totalPages} onChange={onPageChange} />
        </section>

        <section className="panel import-panel">
          <div>
            <p className="section-eyebrow">Batch Import</p>
            <h3>批量导入</h3>
            <p>支持 CSV、XLSX、XLS。相同产品编号的多行会归并为一台设备。</p>
          </div>
          <label className="button button-outline upload-button">
            {busy === "import" ? "导入中..." : "选择文件"}
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              disabled={busy === "import"}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.target.value = "";
              }}
            />
          </label>
          {importResult && (
            <div className="import-result">
              <span className="success-text">成功 {importResult.successes.length} 台</span>
              <span className={importResult.errors.length > 0 ? "error-text" : "muted-text"}>
                错误 {importResult.errors.length} 条
              </span>
              {importResult.errors.map((importError, index) => (
                <p key={`${importError.productNo ?? "row"}-${index}`}>
                  {importError.productNo || "未识别设备"}（
                  {formatImportErrorLocation(importError)}）：{importError.message}
                </p>
              ))}
            </div>
          )}
        </section>
      </section>
    </>
  );
}

function SummaryRow({
  statistics,
  workloadLabel,
}: {
  statistics: Statistics | null;
  workloadLabel: string;
}) {
  return (
    <section className="summary-row" aria-label="统计概览">
      <SummaryCard label="检测设备" value={statistics?.totalDevices ?? "—"} tone="blue" />
      <SummaryCard
        label="合格设备"
        value={statistics?.qualifiedDevices ?? "—"}
        tone="green"
      />
      <SummaryCard
        label="合格率"
        value={formatQualificationRate(statistics)}
        tone="teal"
      />
      <SummaryCard
        label={workloadLabel}
        value={statistics?.monthlyWorkload ?? "—"}
        tone="orange"
      />
    </section>
  );
}

function StatisticsPanel({
  filters,
  statistics,
  loading,
  error,
  onChange,
  onRefresh,
}: {
  filters: StatisticsFilters;
  statistics: Statistics | null;
  loading: boolean;
  error: string;
  onChange: (filters: StatisticsFilters) => void;
  onRefresh: () => void;
}) {
  const manufacturerRates = statistics?.manufacturerRates ?? [];

  return (
    <section className="statistics-panel panel" aria-label="统计筛选与厂商合格率">
      <div className="panel-heading statistics-heading">
        <div>
          <p className="section-eyebrow">Statistics</p>
          <h2>统计条件</h2>
        </div>
        <span className="statistics-status" aria-live="polite">
          {loading ? "统计加载中..." : "按条件查看当前数据"}
        </span>
      </div>
      <div className="statistics-controls">
        <label className="field">
          <span>统计厂商</span>
          <input
            value={filters.manufacturer}
            onChange={(event) => onChange({ ...filters, manufacturer: event.target.value })}
            placeholder="全部厂商"
          />
        </label>
        <label className="field">
          <span>检测开始日期</span>
          <input
            type="date"
            value={filters.inspectionAtFrom}
            onChange={(event) =>
              onChange({ ...filters, inspectionAtFrom: event.target.value })
            }
          />
        </label>
        <label className="field">
          <span>检测结束日期</span>
          <input
            type="date"
            value={filters.inspectionAtTo}
            onChange={(event) =>
              onChange({ ...filters, inspectionAtTo: event.target.value })
            }
          />
        </label>
        <label className="field">
          <span>工作量月份</span>
          <input
            type="month"
            value={filters.workloadMonth}
            onChange={(event) => onChange({ ...filters, workloadMonth: event.target.value })}
          />
        </label>
        <button
          className="button button-primary statistics-refresh"
          type="button"
          disabled={loading}
          onClick={onRefresh}
        >
          {loading ? "刷新中..." : "刷新统计"}
        </button>
      </div>
      {error && (
        <div className="statistics-error feedback feedback-error" role="alert">
          {error}
        </div>
      )}
      <div className="manufacturer-rates">
        <div className="manufacturer-rates-heading">
          <div>
            <h3>按厂商合格率</h3>
            <p>统计范围内按厂商汇总设备合格情况。</p>
          </div>
        </div>
        {manufacturerRates.length === 0 ? (
          <div className="statistics-empty">当前条件下没有厂商合格率数据。</div>
        ) : (
          <div className="manufacturer-rates-table-wrap">
            <table className="manufacturer-rates-table">
              <thead>
                <tr>
                  <th>厂商</th>
                  <th>设备数</th>
                  <th>合格设备</th>
                  <th>合格率</th>
                </tr>
              </thead>
              <tbody>
                {manufacturerRates.map((rate) => (
                  <tr key={rate.manufacturer}>
                    <td>{rate.manufacturer || "未填写厂商"}</td>
                    <td>{rate.totalDevices}</td>
                    <td>{rate.qualifiedDevices}</td>
                    <td>{(rate.qualificationRate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function DeviceDetailPage({
  isEditing,
  loading,
  device,
  form,
  report,
  busy,
  onBack,
  onNew,
  onSave,
  onDelete,
  onReport,
  onPrint,
  onFormChange,
  onDetailChange,
  onAddDetail,
  onRemoveDetail,
}: {
  isEditing: boolean;
  loading: boolean;
  device: DeviceSnapshot | null;
  form: DeviceForm;
  report: Report | null;
  busy: string;
  onBack: () => void;
  onNew: () => void;
  onSave: () => void;
  onDelete: () => void;
  onReport: () => void;
  onPrint: () => void;
  onFormChange: (field: keyof Omit<DeviceForm, "details">, value: string) => void;
  onDetailChange: (index: number, field: keyof DetailForm, value: string) => void;
  onAddDetail: () => void;
  onRemoveDetail: (index: number) => void;
}) {
  const savedDetails = useMemo(
    () => new Map((device?.details ?? []).map((detail) => [detail.itemCode, detail.result])),
    [device],
  );

  return (
    <>
      <div className="detail-breadcrumb">
        <button className="text-button" type="button" onClick={onBack}>
          ← 返回设备列表
        </button>
        <span aria-hidden="true">/</span>
        <span>{isEditing ? device?.productNo || "设备详情" : "新建设备"}</span>
      </div>

      {loading ? (
        <section className="panel loading-panel">
          <strong>设备数据加载中...</strong>
        </section>
      ) : (
        <section className="detail-page panel">
          <div className="panel-heading panel-heading-editor">
            <div>
              <p className="section-eyebrow">{isEditing ? "Device Detail" : "New Device"}</p>
              <h2>{isEditing ? "设备详情" : "新建设备"}</h2>
              <p className="panel-subtitle">
                {isEditing
                  ? "查看当前检定数据，修改后保存会重新计算项目和整机结果。"
                  : "录入设备信息和本次实际检测的实验明细。"}
              </p>
            </div>
            <div className="editor-actions no-print">
              {isEditing && (
                <button
                  className="button button-danger-quiet"
                  type="button"
                  disabled={busy === "delete"}
                  onClick={onDelete}
                >
                  {busy === "delete" ? "删除中..." : "删除设备"}
                </button>
              )}
              <button className="button button-outline" type="button" onClick={onNew}>
                新建设备
              </button>
              <button
                className="button button-primary"
                type="button"
                disabled={busy === "save"}
                onClick={onSave}
              >
                {busy === "save" ? "保存中..." : "保存当前数据"}
              </button>
            </div>
          </div>

          <div className="detail-status-row">
            <div>
              <span className="muted-text">产品编号</span>
              <strong>{form.productNo || "待填写"}</strong>
            </div>
            {device && (
              <div>
                <span className="muted-text">当前整机结果</span>
                <span className={`result-pill ${resultClass(device.result)}`}>
                  {resultLabel(device.result)}
                </span>
              </div>
            )}
          </div>

          <div className="form-section">
            <div className="form-section-heading">
              <div>
                <h3>设备信息</h3>
                <p>产品编号用于识别设备，同编号保存时会更新当前数据。</p>
              </div>
            </div>
            <div className="form-grid">
              <Field label="产品编号" required>
                <input
                  value={form.productNo}
                  onChange={(event) => onFormChange("productNo", event.target.value)}
                  placeholder="例如 PT-001"
                  readOnly={isEditing}
                />
              </Field>
              <Field label="设备名称">
                <input
                  value={form.productName}
                  onChange={(event) => onFormChange("productName", event.target.value)}
                  placeholder="例如 互感器二次压降检测仪"
                />
              </Field>
              <Field label="厂商">
                <input
                  value={form.manufacturer}
                  onChange={(event) => onFormChange("manufacturer", event.target.value)}
                  placeholder="设备制造商"
                />
              </Field>
              <Field label="型号">
                <input
                  value={form.model}
                  onChange={(event) => onFormChange("model", event.target.value)}
                  placeholder="设备型号"
                />
              </Field>
              <Field label="产地">
                <input
                  value={form.origin}
                  onChange={(event) => onFormChange("origin", event.target.value)}
                  placeholder="生产地"
                />
              </Field>
              <Field label="生产日期">
                <input
                  type="date"
                  value={form.productionDate}
                  onChange={(event) => onFormChange("productionDate", event.target.value)}
                />
              </Field>
              <Field label="检测时间" required>
                <input
                  type="datetime-local"
                  value={form.inspectionAt}
                  onChange={(event) => onFormChange("inspectionAt", event.target.value)}
                />
              </Field>
            </div>
          </div>

          <div className="form-section details-section">
            <div className="form-section-heading">
              <div>
                <h3>实验明细</h3>
                <p>已保存的项目结果由服务端计算；修改后需保存才能更新结果。</p>
              </div>
              <button
                className="button button-outline button-small no-print"
                type="button"
                onClick={onAddDetail}
              >
                添加项目
              </button>
            </div>
            <div className="details-table-wrap">
              <table className="details-table">
                <thead>
                  <tr>
                    <th>项目</th>
                    <th>档位</th>
                    <th>目标点</th>
                    <th>下限</th>
                    <th>上限</th>
                    <th>实测值</th>
                    <th>已保存结果</th>
                    <th>
                      <span className="sr-only">操作</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {form.details.map((detail, index) => {
                    const savedResult = savedDetails.get(detail.itemCode);
                    return (
                      <tr key={`${index}-${detail.itemCode}`}>
                        <td>
                          <input
                            value={detail.itemCode}
                            onChange={(event) =>
                              onDetailChange(index, "itemCode", event.target.value)
                            }
                            placeholder="PT1"
                            aria-label={`第 ${index + 1} 行项目`}
                          />
                        </td>
                        <td>
                          <input
                            value={detail.grade}
                            onChange={(event) =>
                              onDetailChange(index, "grade", event.target.value)
                            }
                            placeholder="100 V"
                            aria-label={`第 ${index + 1} 行档位`}
                          />
                        </td>
                        {numberFields.map((field) => (
                          <td key={field}>
                            <input
                              type="number"
                              step="any"
                              value={detail[field]}
                              onChange={(event) =>
                                onDetailChange(index, field, event.target.value)
                              }
                              placeholder="0.00"
                              aria-label={`第 ${index + 1} 行${fieldLabel(field)}`}
                            />
                          </td>
                        ))}
                        <td>
                          <span className={`result-pill ${resultClass(savedResult)}`}>
                            {savedResult ? resultLabel(savedResult) : "待保存"}
                          </span>
                        </td>
                        <td>
                          <button
                            className="icon-button no-print"
                            type="button"
                            title="删除项目"
                            aria-label={`删除第 ${index + 1} 行`}
                            disabled={form.details.length === 1}
                            onClick={() => onRemoveDetail(index)}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="editor-footer no-print">
            <span className="muted-text">
              报告只读取最新已保存的数据，未保存修改不会出现在报告中。
            </span>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy === "report" || !isEditing}
              onClick={onReport}
            >
              {busy === "report" ? "载入中..." : "预览检测报告"}
            </button>
          </div>
        </section>
      )}

      {report && <ReportPanel report={report} onPrint={onPrint} />}
    </>
  );
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const pageItems = buildPageItems(page, totalPages);

  return (
    <div className="pagination">
      <span className="muted-text">
        第 {page} / {totalPages} 页
      </span>
      <div className="pagination-controls">
        <button
          className="button button-outline button-small"
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          上一页
        </button>
        {pageItems.map((item, index) =>
          item === "ellipsis" ? (
            <span className="pagination-ellipsis" key={`ellipsis-${index}`}>
              …
            </span>
          ) : (
            <button
              className={`page-button ${item === page ? "is-current" : ""}`}
              type="button"
              key={item}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onChange(item)}
            >
              {item}
            </button>
          ),
        )}
        <button
          className="button button-outline button-small"
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          下一页
        </button>
      </div>
    </div>
  );
}

function buildPageItems(page: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (page <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", totalPages];
  }
  if (page >= totalPages - 3) {
    return [
      1,
      "ellipsis",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [1, "ellipsis", page - 1, page, page + 1, "ellipsis", totalPages];
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: "blue" | "green" | "teal" | "orange";
}) {
  return (
    <div className={`summary-card summary-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <em aria-hidden="true">*</em>}
      </span>
      {children}
    </label>
  );
}

function ReportPanel({ report, onPrint }: { report: Report; onPrint: () => void }) {
  return (
    <section className="report-panel panel">
      <div className="panel-heading report-heading no-print">
        <div>
          <p className="section-eyebrow">Generated Report</p>
          <h2>检测报告预览</h2>
        </div>
        <div className="report-actions">
          <button className="button button-outline" type="button" onClick={onPrint}>
            打印 / 导出 PDF
          </button>
        </div>
      </div>
      <article className="report-sheet">
        <div className="report-title">
          <div>
            <p>检测记录</p>
            <h3>互感器二次压降检测仪检定报告</h3>
          </div>
          <span className={`report-result ${resultClass(report.result)}`}>
            {resultLabel(report.result)}
          </span>
        </div>
        <dl className="report-meta">
          <ReportMeta label="产品编号" value={report.productNo} />
          <ReportMeta label="设备名称" value={report.productName} />
          <ReportMeta label="厂商" value={report.manufacturer} />
          <ReportMeta label="型号" value={report.model} />
          <ReportMeta label="产地" value={report.origin} />
          <ReportMeta label="生产日期" value={formatDateOnly(report.productionDate)} />
          <ReportMeta label="检测时间" value={formatDate(report.inspectionAt)} />
          <ReportMeta label="数据更新时间" value={formatDate(report.updatedAt)} />
        </dl>
        <div className="report-details">
          <h4>实验明细</h4>
          <table className="report-table">
            <thead>
              <tr>
                <th>项目</th>
                <th>档位</th>
                <th>目标点</th>
                <th>下限</th>
                <th>上限</th>
                <th>实测值</th>
                <th>结果</th>
              </tr>
            </thead>
            <tbody>
              {report.details.map((detail) => (
                <tr key={`${detail.itemCode}-${detail.grade}`}>
                  <td>{detail.itemCode}</td>
                  <td>{detail.grade}</td>
                  <td>{detail.targetPoint}</td>
                  <td>{detail.lowerBound}</td>
                  <td>{detail.upperBound}</td>
                  <td>{detail.measuredValue}</td>
                  <td>
                    <span className={`result-pill ${resultClass(detail.result)}`}>
                      {resultLabel(detail.result)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="report-footnote">
          报告生成时间：{formatDate(report.generatedAt)}。本报告反映设备当前已保存的最新检定数据。
        </p>
      </article>
    </section>
  );
}

function ReportMeta({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || "未填写"}</dd>
    </div>
  );
}

function fieldLabel(field: (typeof numberFields)[number]): string {
  return {
    targetPoint: "目标点",
    lowerBound: "下限",
    upperBound: "上限",
    measuredValue: "实测值",
  }[field];
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "操作失败，请稍后重试。";
}

function formatImportErrorLocation(error: {
  rowNumber?: number;
  rowNumbers?: number[];
  field?: string;
}): string {
  const rowNumbers =
    error.rowNumbers ??
    (error.rowNumber === undefined ? [] : [error.rowNumber]);
  const location =
    rowNumbers.length > 0 ? `第 ${rowNumbers.join(", ")} 行` : "未识别行";
  return error.field ? `${location}，字段 ${error.field}` : location;
}

export default App;
