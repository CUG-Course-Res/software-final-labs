# 互感器二次压降检测仪检定信息管理系统

- [./assignment/](./assignment/) 考核要求
- [./submission-requirements.md](./submission-requirements.md) 提交要求
- [./understanding/](./understanding/) 入门笔记
- [./domain/](./domain/) 领域设计
- [./development/](./development/) 开发指南
- [./report/](./report/) 报告模板

## 用例图

![用例图](./figures/use-case.svg)

## 活动图

![活动图](./figures/activity.svg)

## 数据流图

![数据流图](./figures/data-flow.svg)

## 状态转换图

```mermaid
stateDiagram-v2
    state "空闲" as Idle
    state "接收数据中" as Input
    state "保存中" as Saving
    state "管理检定数据中" as Manage
    state "查询统计中" as Query
    state "查看报告中" as Report

    [*] --> Idle : 启动
    Idle --> Input : 手动录入或批量导入
    Input --> Saving : 提交数据
    Saving --> Manage : 保存成功
    Idle --> Manage : 打开已有记录
    Manage --> Input : 修改数据
    Manage --> Idle : 结束管理或删除完成
    Idle --> Query : 提交查询条件
    Query --> Idle : 关闭结果
    Query --> Report : 选取记录生成报告
    Manage --> Report : 生成报告
    Report --> Report : 打印或导出 PDF
    Report --> Manage : 结束预览
    Idle --> [*] : 退出
```

## 实体属性图

![实体属性图](./figures/attributes.svg)

## ER 图

![ER 图](./figures/er.svg)

## 系统架构图

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 16, "rankSpacing": 24}}}%%
flowchart TB
    subgraph UI[界面交互层]
        direction LR
        A1[检定数据录入]
        A2[设备当前数据管理]
        A3[查询与统计]
        A4[报告预览与输出]
        A1 ~~~ A2 ~~~ A3 ~~~ A4
    end

    subgraph Service[业务服务层]
        direction LR
        B1[数据输入]
        B2[数据管理]
        B3[查询统计]
        B4[报告生成]
        B1 ~~~ B2 ~~~ B3 ~~~ B4
    end

    subgraph Data[数据与输出层]
        direction LR
        C1[CSV / Excel 读取]
        C2[(PostgreSQL)]
        C3[打印与 PDF 导出]
        C1 ~~~ C2 ~~~ C3
    end

    UI <-->|操作请求与处理结果| Service
    Service <-->|文件读取、数据读写与报告输出| Data
```

## 功能模块结构图

![功能模块结构图](./figures/modules.svg)

## 类图

```mermaid
classDiagram
    direction LR
    class Device {
        -productNo
        -productName
        -manufacturer
        -model
        -origin
        -inspectionAt
        -updatedAt
        -result
        +updateCurrentData()
        +toSnapshot()
    }
    class 实验明细 {
        -itemCode
        -grade
        -targetPoint
        -lowerBound
        -upperBound
        -measuredValue
        -result
    }
    class DeviceRepository {
        +findByProductNo()
        +save()
        +deleteByProductNo()
    }
    class ApplicationServices {
        +createOrUpdateDevice()
        +importDevices()
        +calculateStatistics()
        +generateReport()
    }
    class ReportView {
        +preview()
        +printOrSavePdf()
    }
    Device "1" *-- "1..*" 实验明细 : 当前数据
    ApplicationServices ..> Device : 创建或更新
    ApplicationServices ..> DeviceRepository : 读取和保存
    ApplicationServices ..> ReportView : 提供报告数据
```

## 打印检测报告时序图

### XLSX 批量导入后打印

```mermaid
sequenceDiagram
    participant U as 检测员
    participant S as 检定系统
    participant D as 数据库
    participant B as 浏览器打印入口

    activate U
    U->>S: 批量导入 XLSX
    activate S
    S->>S: 校验导入数据
    S->>D: 按产品编号保存当前设备数据
    activate D
    D-->>S: 入库成功
    deactivate D
    S-->>U: 列出已保存设备
    deactivate S
    U->>S: 选取一台设备预览
    activate S
    S->>D: 按产品编号读取最新数据
    activate D
    D-->>S: 返回检定数据
    deactivate D
    S->>S: 生成检测报告
    S-->>U: 展示报告预览
    deactivate S
    U->>S: 选择打印或导出 PDF
    activate S
    S->>B: 调用浏览器打印入口
    deactivate S
    B->>B: 选择打印机或 Save as PDF
    B-->>U: 输出纸质报告或 PDF
    deactivate U
```

### 修改设备当前数据后打印

```mermaid
sequenceDiagram
    participant U as 检测员
    participant S as 检定系统
    participant D as 数据库
    participant B as 浏览器打印入口

    activate U
    U->>S: 打开已有设备
    activate S
    S->>D: 按产品编号读取当前数据
    activate D
    D-->>S: 返回检定数据
    deactivate D
    S-->>U: 展示设备当前数据
    deactivate S
    U->>S: 修改并保存
    activate S
    S->>D: 更新设备当前数据
    activate D
    D-->>S: 保存成功
    deactivate D
    S-->>U: 修改已保存
    deactivate S
    U->>S: 预览该设备的报告
    activate S
    S->>D: 按产品编号读取最新值
    activate D
    D-->>S: 返回最新检定数据
    deactivate D
    S->>S: 生成检测报告
    S-->>U: 展示报告预览
    deactivate S
    U->>S: 选择打印或导出 PDF
    activate S
    S->>B: 调用浏览器打印入口
    deactivate S
    B->>B: 选择打印机或 Save as PDF
    B-->>U: 输出纸质报告或 PDF
    deactivate U
```
