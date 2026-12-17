# Api Architecture

```mermaid
flowchart TB
    Frontend[React 前端]

    subgraph API[Fastify HTTP API]
        ListAPI["GET /api/devices<br/>设备列表、搜索、筛选、分页"]
        DetailAPI["GET /api/devices/:productNo<br/>读取设备详情"]
        CreateAPI["POST /api/devices<br/>新建设备"]
        UpdateAPI["PUT /api/devices/:productNo<br/>修改设备"]
        DeleteAPI["DELETE /api/devices/:productNo<br/>删除设备"]
        ReportAPI["GET /api/devices/:productNo/report<br/>生成报告"]
        ImportAPI["POST /api/import<br/>导入 CSV / Excel"]
        StatsAPI["GET /api/statistics<br/>查询统计"]
    end

    subgraph Backend[后端处理层]
        Input[请求参数校验<br/>http/input.ts]
        Service[应用服务<br/>application/services.ts]
        Domain[领域规则<br/>Device / TestDetail]
        Query[查询实现<br/>device-query.ts]
        Repository[保存实现<br/>device-repository.ts]
    end

    DB[(PostgreSQL)]
    Print[浏览器打印或导出 PDF]

    Frontend --> ListAPI
    Frontend --> DetailAPI
    Frontend --> CreateAPI
    Frontend --> UpdateAPI
    Frontend --> DeleteAPI
    Frontend --> ReportAPI
    Frontend --> ImportAPI
    Frontend --> StatsAPI

    ListAPI --> Input
    DetailAPI --> Input
    CreateAPI --> Input
    UpdateAPI --> Input
    DeleteAPI --> Input
    ReportAPI --> Input
    ImportAPI --> Input
    StatsAPI --> Input

    Input --> Service
    Service --> Domain
    Service --> Query
    Service --> Repository
    Query --> DB
    Repository --> DB
    Service --> ReportAPI
    ReportAPI --> Print
```
