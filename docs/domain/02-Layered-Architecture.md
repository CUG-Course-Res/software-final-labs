# Layered Architecture

后端是按领域驱动设计 (DDD) 分层的模块化单体 . 以修改 CT1 的实测值为例 , 四层各自负责以下工作 :

| 层 | 职责 | 代码位置 |
|---|---|---|
| 表现层 | React 提交表单 , Fastify 校验请求格式并返回结果 . | [App.tsx](../../apps/web/src/App.tsx) , [http/](../../apps/api/src/http/) |
| 应用层 | 按产品编号读取设备 , 调用领域对象更新数据 , 再交给仓储保存 . | [services.ts](../../apps/api/src/application/services.ts) |
| 领域层 | `TestDetail` 判断 CT1 是否合格 , `Device` 汇总所有项目的结果 . | [packages/domain/src/](../../packages/domain/src/) |
| 基础设施层 | 用 Drizzle 在同一个 PostgreSQL 事务中写入设备和实验明细 . | [device-repository.ts](../../apps/api/src/infrastructure/device-repository.ts) |

## DDD 依赖关系图

```mermaid
flowchart TB
    subgraph Presentation["表现层"]
        direction LR
        Web["React 前端"]
        HTTP["Fastify 路由"]
        Web -->|HTTP| HTTP
    end

    subgraph Application["应用层"]
        direction LR
        Services["Application Services"]
        Ports["端口接口"]
        Services -->|依赖| Ports
    end

    subgraph Domain["领域层"]
        direction LR
        Device["Device 聚合根"]
        Detail["TestDetail"]
        Device -->|包含| Detail
    end

    subgraph Infrastructure["基础设施层"]
        direction LR
        Repository["Drizzle Repository"]
        Database[("PostgreSQL")]
        Repository -->|读写| Database
    end

    Presentation -->|调用用例| Application
    Application -->|执行业务行为| Domain
    Infrastructure -.->|实现端口接口| Application
```

实线表示调用或数据关系 , 虚线表示基础设施层实现应用层接口 . 领域层不依赖 Fastify、React 或 PostgreSQL .

## 依赖关系

应用层通过接口访问数据库 . [app.ts](../../apps/api/src/app.ts) 在启动时把具体实现传给 `createApplicationServices()` .

| 接口 | 实现 | 用途 |
|---|---|---|
| `DeviceRepository` | `DrizzleDeviceRepository` | 按产品编号读取、保存或删除一台设备 . |
| `DeviceQueryPort` | `DrizzleDeviceQuery` | 按条件读取设备列表和实验明细 , 供查询与统计使用 . |
| `ClockPort` | `systemClock` | 提供保存时间和报告生成时间 , 测试时可以换成固定时间 . |

领域层不读文件、不访问数据库 , 也不依赖 React 或 Fastify . 手动录入和文件导入共用 `calculateItemResult()` 和 `calculateDeviceResult()` , 可以直接用一组实验数据测试这两个函数 .

文件读取由 [parser.ts](../../apps/api/src/import/parser.ts) 负责 . 报告由前端的 `ReportPanel` 展示 , 打印和 PDF 导出由浏览器处理 .
