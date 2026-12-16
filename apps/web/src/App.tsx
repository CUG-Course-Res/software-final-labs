import { useCallback, useEffect, useMemo, useState } from "react";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

type ApiStatus = "checking" | "available" | "unavailable";
type DeviceResult = "qualified" | "unqualified";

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
  return result === "qualified" ? "合格" : "不合格";
}

function resultClass(result?: DeviceResult): string {
  return result === "qualified" ? "result-qualified" : "result-unqualified";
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
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [devices, setDevices] = useState<DeviceSnapshot[]>([]);
  const [selectedProductNo, setSelectedProductNo] = useState("");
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
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const loadDevices = useCallback(async () => {
    const result = await request<{ devices: DeviceSnapshot[] }>("/api/devices");
    setDevices(result.devices);
    return result.devices;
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

  const refresh = useCallback(async () => {
    setBusy("refresh");
    setError("");
    try {
      await Promise.all([loadDevices(), loadStatistics()]);
      setNotice("数据已刷新。");
    } catch (refreshError) {
      setError(getErrorMessage(refreshError));
    } finally {
      setBusy("");
    }
  }, [loadDevices, loadStatistics]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/health`, { signal: controller.signal })
      .then((response) => setApiStatus(response.ok ? "available" : "unavailable"))
      .catch(() => setApiStatus("unavailable"));

    void refresh();
    return () => controller.abort();
  }, []);

  const visibleDevices = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return devices;
    return devices.filter((device) =>
      [device.productNo, device.productName, device.manufacturer, device.model]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword)),
    );
  }, [devices, search]);

  function selectDevice(device: DeviceSnapshot) {
    setSelectedProductNo(device.productNo);
    setForm(fromDevice(device));
    setReport(null);
    setError("");
    setNotice(`已载入 ${device.productNo}。`);
  }

  function startNew() {
    setSelectedProductNo("");
    setForm(emptyForm());
    setReport(null);
    setImportResult(null);
    setError("");
    setNotice("已准备新的设备记录。");
  }

  function updateForm(field: keyof Omit<DeviceForm, "details">, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateDetail(
    index: number,
    field: keyof DetailForm,
    value: string,
  ) {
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
      const editingProductNo = selectedProductNo.trim();
      const isEditing = editingProductNo.length > 0;
      const productNo = isEditing ? editingProductNo : payload.productNo;
      const result = await request<{
        action: "created" | "updated";
        device: DeviceSnapshot;
      }>(isEditing ? `/api/devices/${encodeURIComponent(productNo)}` : "/api/devices", {
        method: isEditing ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, productNo }),
      });
      setSelectedProductNo(result.device.productNo);
      setForm(fromDevice(result.device));
      setDevices((current) => {
        const remaining = current.filter(
          (device) => device.productNo !== result.device.productNo,
        );
        return [...remaining, result.device].sort((left, right) =>
          left.productNo.localeCompare(right.productNo),
        );
      });
      setNotice(result.action === "created" ? "设备已保存。" : "设备当前数据已更新。");
      setReport(null);
      await loadStatistics();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy("");
    }
  }

  async function deleteDevice() {
    if (!selectedProductNo) return;
    if (!window.confirm(`确定删除设备 ${selectedProductNo} 及其当前实验数据吗？`)) return;

    setBusy("delete");
    setError("");
    try {
      await request(`/api/devices/${encodeURIComponent(selectedProductNo)}`, {
        method: "DELETE",
      });
      setDevices((current) =>
        current.filter((device) => device.productNo !== selectedProductNo),
      );
      startNew();
      setNotice("设备及其当前实验数据已删除。");
      await loadStatistics();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy("");
    }
  }

  async function loadReport() {
    if (!form.productNo.trim()) {
      setError("请先选择或保存一台设备。");
      return;
    }
    setBusy("report");
    setError("");
    try {
      const result = await request<Report>(
        `/api/devices/${encodeURIComponent(form.productNo.trim())}/report`,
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
      await Promise.all([loadDevices(), loadStatistics()]);
      setNotice(`导入完成：${result.successes.length} 台成功，${result.errors.length} 条错误。`);
    } catch (importError) {
      setError(getErrorMessage(importError));
    } finally {
      setBusy("");
    }
  }

  const selectedDevice = devices.find((device) => device.productNo === selectedProductNo);
  const manufacturerOptions = useMemo(
    () =>
      Array.from(
        new Set(
          devices
            .map((device) => device.manufacturer?.trim())
            .filter((manufacturer): manufacturer is string => Boolean(manufacturer)),
        ),
      ).sort((left, right) => left.localeCompare(right)),
    [devices],
  );
  const workloadLabel = statisticsFilters.workloadMonth
    ? `${statisticsFilters.workloadMonth.replace("-", " 年 ")} 月工作量`
    : "月度工作量";
  const manufacturerRates = statistics?.manufacturerRates ?? [];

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

        <section className="statistics-panel panel" aria-label="统计筛选与厂商合格率">
          <div className="panel-heading statistics-heading">
            <div>
              <p className="section-eyebrow">Statistics</p>
              <h2>统计条件</h2>
            </div>
            <span className="statistics-status" aria-live="polite">
              {statisticsLoading ? "统计加载中..." : "按条件查看当前数据"}
            </span>
          </div>
          <div className="statistics-controls">
            <label className="field">
              <span>统计厂商</span>
              <select
                value={statisticsFilters.manufacturer}
                onChange={(event) =>
                  setStatisticsFilters((current) => ({
                    ...current,
                    manufacturer: event.target.value,
                  }))
                }
              >
                <option value="">全部厂商</option>
                {manufacturerOptions.map((manufacturer) => (
                  <option key={manufacturer} value={manufacturer}>
                    {manufacturer}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>检测开始日期</span>
              <input
                type="date"
                value={statisticsFilters.inspectionAtFrom}
                onChange={(event) =>
                  setStatisticsFilters((current) => ({
                    ...current,
                    inspectionAtFrom: event.target.value,
                  }))
                }
              />
            </label>
            <label className="field">
              <span>检测结束日期</span>
              <input
                type="date"
                value={statisticsFilters.inspectionAtTo}
                onChange={(event) =>
                  setStatisticsFilters((current) => ({
                    ...current,
                    inspectionAtTo: event.target.value,
                  }))
                }
              />
            </label>
            <label className="field">
              <span>工作量月份</span>
              <input
                type="month"
                value={statisticsFilters.workloadMonth}
                onChange={(event) =>
                  setStatisticsFilters((current) => ({
                    ...current,
                    workloadMonth: event.target.value,
                  }))
                }
              />
            </label>
            <button
              className="button button-primary statistics-refresh"
              type="button"
              disabled={statisticsLoading}
              onClick={() => void refreshStatistics()}
            >
              {statisticsLoading ? "刷新中..." : "刷新统计"}
            </button>
          </div>
          {statisticsError && (
            <div className="statistics-error feedback feedback-error" role="alert">
              {statisticsError}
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

        <div className="feedback-stack" aria-live="polite">
          {error && <div className="feedback feedback-error">{error}</div>}
          {notice && <div className="feedback feedback-success">{notice}</div>}
        </div>

        <section className="content-grid">
          <aside className="device-panel panel">
            <div className="panel-heading">
              <div>
                <p className="section-eyebrow">Current Records</p>
                <h2>设备记录</h2>
              </div>
              <span className="record-count">{devices.length}</span>
            </div>
            <div className="list-toolbar">
              <label className="search-field">
                <span className="sr-only">搜索设备</span>
                <span aria-hidden="true">⌕</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="搜索编号、厂商或型号"
                />
              </label>
              <button className="button button-primary button-small" type="button" onClick={startNew}>
                新建设备
              </button>
            </div>
            <div className="device-list">
              {visibleDevices.length === 0 ? (
                <div className="empty-list">
                  <strong>{devices.length === 0 ? "还没有设备记录" : "没有匹配记录"}</strong>
                  <span>
                    {devices.length === 0
                      ? "从右侧录入第一台设备，或导入 CSV / Excel。"
                      : "尝试修改搜索关键词。"}
                  </span>
                </div>
              ) : (
                visibleDevices.map((device) => (
                  <button
                    className={`device-list-item ${
                      selectedProductNo === device.productNo ? "is-selected" : ""
                    }`}
                    key={device.productNo}
                    type="button"
                    onClick={() => selectDevice(device)}
                  >
                    <span className="device-list-main">
                      <strong>{device.productNo}</strong>
                      <span>
                        {device.manufacturer || "未填写厂商"} · {device.model || "未填写型号"}
                      </span>
                    </span>
                    <span className={`result-pill ${resultClass(device.result)}`}>
                      {resultLabel(device.result)}
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="import-box">
              <div>
                <strong>批量导入</strong>
                <span>支持 CSV、XLSX、XLS</span>
              </div>
              <label className="button button-outline button-small upload-button">
                {busy === "import" ? "导入中..." : "选择文件"}
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  disabled={busy === "import"}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importFile(file);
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
            </div>
          </aside>

          <section className="editor-panel panel">
            <div className="panel-heading panel-heading-editor">
              <div>
                <p className="section-eyebrow">{selectedProductNo ? "Edit Record" : "New Record"}</p>
                <h2>{selectedProductNo ? "编辑当前检定数据" : "录入设备检定数据"}</h2>
              </div>
              <div className="editor-actions">
                {selectedProductNo && (
                  <button className="button button-danger-quiet" type="button" onClick={() => void deleteDevice()}>
                    删除
                  </button>
                )}
                <button className="button button-outline" type="button" onClick={startNew}>
                  清空
                </button>
                <button
                  className="button button-primary"
                  type="button"
                  disabled={busy === "save"}
                  onClick={() => void saveDevice()}
                >
                  {busy === "save" ? "保存中..." : "保存当前数据"}
                </button>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-heading">
                <div>
                  <h3>设备信息</h3>
                  <p>产品编号用于识别设备，同编号保存时会更新当前数据。</p>
                </div>
                {selectedProductNo && (
                  <span className={`result-pill ${resultClass(selectedDevice?.result)}`}>
                    当前结果 {resultLabel(selectedDevice?.result)}
                  </span>
                )}
              </div>
              <div className="form-grid">
                <Field label="产品编号" required>
                  <input
                    value={form.productNo}
                    onChange={(event) => updateForm("productNo", event.target.value)}
                    placeholder="例如 PT-001"
                    readOnly={Boolean(selectedProductNo)}
                  />
                </Field>
                <Field label="设备名称">
                  <input
                    value={form.productName}
                    onChange={(event) => updateForm("productName", event.target.value)}
                    placeholder="例如 互感器二次压降检测仪"
                  />
                </Field>
                <Field label="厂商">
                  <input
                    value={form.manufacturer}
                    onChange={(event) => updateForm("manufacturer", event.target.value)}
                    placeholder="设备制造商"
                  />
                </Field>
                <Field label="型号">
                  <input
                    value={form.model}
                    onChange={(event) => updateForm("model", event.target.value)}
                    placeholder="设备型号"
                  />
                </Field>
                <Field label="产地">
                  <input
                    value={form.origin}
                    onChange={(event) => updateForm("origin", event.target.value)}
                    placeholder="生产地"
                  />
                </Field>
                <Field label="生产日期">
                  <input
                    type="date"
                    value={form.productionDate}
                    onChange={(event) => updateForm("productionDate", event.target.value)}
                  />
                </Field>
                <Field label="检测时间" required>
                  <input
                    type="datetime-local"
                    value={form.inspectionAt}
                    onChange={(event) => updateForm("inspectionAt", event.target.value)}
                  />
                </Field>
              </div>
            </div>

            <div className="form-section details-section">
              <div className="form-section-heading">
                <div>
                  <h3>实验明细</h3>
                  <p>录入本次实际检测的项目，结果由服务端保存后返回。</p>
                </div>
                <button className="button button-outline button-small" type="button" onClick={addDetail}>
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
                      <th><span className="sr-only">操作</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.details.map((detail, index) => (
                      <tr key={`${index}-${detail.itemCode}`}>
                        <td>
                          <input
                            value={detail.itemCode}
                            onChange={(event) => updateDetail(index, "itemCode", event.target.value)}
                            placeholder="PT1"
                            aria-label={`第 ${index + 1} 行项目`}
                          />
                        </td>
                        <td>
                          <input
                            value={detail.grade}
                            onChange={(event) => updateDetail(index, "grade", event.target.value)}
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
                              onChange={(event) => updateDetail(index, field, event.target.value)}
                              placeholder="0.00"
                              aria-label={`第 ${index + 1} 行${fieldLabel(field)}`}
                            />
                          </td>
                        ))}
                        <td>
                          <button
                            className="icon-button"
                            type="button"
                            title="删除项目"
                            aria-label={`删除第 ${index + 1} 行`}
                            disabled={form.details.length === 1}
                            onClick={() => removeDetail(index)}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="editor-footer">
              <span className="muted-text">保存后，系统会根据最新数据生成项目结果和整机结果。</span>
              <button
                className="button button-secondary"
                type="button"
                disabled={busy === "report" || !selectedProductNo}
                onClick={() => void loadReport()}
              >
                {busy === "report" ? "载入中..." : "预览检测报告"}
              </button>
            </div>
          </section>
        </section>

        {report && <ReportPanel report={report} onPrint={() => window.print()} />}
      </main>
    </div>
  );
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
      <div className="panel-heading report-heading">
        <div>
          <p className="section-eyebrow">Generated Report</p>
          <h2>检测报告预览</h2>
        </div>
        <div className="report-actions no-print">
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
