# Layered Architecture

本项目采用轻量级 DDD 和模块化单体 . 后端使用 TypeScript、Fastify、Drizzle 和 PostgreSQL , 前端使用 React + Vite .

## Layer Responsibilities

| 层 | 职责 | 项目例子 |
| --- | --- | --- |
| Presentation | 接收输入并返回结果 | React 页面、Fastify 路由、参数格式检查 . |
| Application | 组织一次完整操作 | 创建或更新设备、批量导入、查询统计、生成报告 . |
| Domain | 保存业务对象和核心规则 | 设备聚合、实验项目判定、整机结果判定 . |
| Infrastructure | 连接外部技术设施 | Drizzle、PostgreSQL、CSV/Excel 读取和浏览器打印/PDF 输出 . |

## Dependency Direction

```text
Presentation -> Application -> Domain
Infrastructure -> Application / Domain interfaces
```

- 表现层调用应用层 , 不直接修改设备聚合 .
- 应用层组织操作顺序 , 不重复实现领域判定 .
- 领域层不依赖 Fastify、React、Drizzle 或 PostgreSQL .
- 基础设施层实现领域层或应用层定义的接口 .
- React 通过 Fastify 访问系统 , 不直接访问数据库 .

## Domain Module

领域模块以设备聚合为中心 :

- `Device` : 设备聚合根 .
- `VerificationData` : 设备当前检定数据 .
- `TestDetail` : 当前实验项目的输入和结果 .
- `MeasurementRange` : 上下限值对象 .
- `Measurement` : 最终实测值对象 .
- `ItemResult` : 项目结果 .
- `DeviceResult` : 整机结果 .

设备聚合负责创建、更新、删除和判定 . 外部不能绕过设备直接修改实验明细 . 跨设备的查询和统计属于应用层查询用例 , 不属于某个设备对象 .

## Application Module

| 用例 | 职责 |
| --- | --- |
| CreateOrUpdateDevice | 按产品编号创建设备或更新当前数据 . |
| ImportDevices | 按产品编号归组批量数据 , 保存正确数据并返回错误信息 . |
| GetDevice | 读取设备当前数据 . |
| ListDevices | 查询设备列表和筛选结果 . |
| DeleteDevice | 删除设备及其当前实验数据 . |
| CalculateStatistics | 按设备计算检测数量、合格率和月度工作量 . |
| GenerateReport | 根据设备最新数据组装报告输出模型 . |
| RenderReport | 将当前设备数据转换为报告预览模型 . |
| PrintOrExportReport | 将报告交给浏览器打印入口 ; 用户可在打印对话框选择打印机或保存为 PDF . |

## Repository Interfaces

| 接口 | 作用 | 实现 |
| --- | --- | --- |
| DeviceRepository | 按产品编号读取、保存和删除设备聚合 | Drizzle + PostgreSQL . |
| DeviceQuery | 查询设备列表和统计结果 | Drizzle 查询实现 . |
| InputFileReader | 读取 CSV/Excel 并转换为统一输入 | 文件解析实现 . |
| ReportRenderer | 将设备数据转换为报告内容 | 报告渲染实现 . |
| BrowserReportOutput | 提供报告页面、打印样式和浏览器打印入口 | React 报告视图与 `window.print()` . |

## Infrastructure Modules

- `persistence` : 数据库连接、Drizzle schema 和仓储实现 .
- `file-import` : CSV/Excel 读取、按产品编号归组和错误记录 .
- `report-output` : 报告渲染、打印样式和浏览器打印/PDF 输出 .
- `http` : Fastify 路由、依赖组装和服务启动 .

文件解析器只负责把输入转换成统一数据 , 不负责改变领域判定规则 .

报告输出不在服务端保存独立文件 . 系统展示当前报告并调用浏览器打印
入口 ; PDF 由浏览器打印对话框保存 .
