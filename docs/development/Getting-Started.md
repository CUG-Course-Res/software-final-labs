# Getting Started

## 本地配置

建议使用 Node.js 22.12 及以上版本和本机 PostgreSQL 15 , 无需 Docker . 在仓库根目录启用 Corepack , 它会使用 `package.json` 指定的 Yarn 4.19.0 .

```bash
corepack enable
yarn install --immutable
cp -n .env.example .env
```

API、Drizzle、数据库脚本和 Vite 都读取根目录下的 `.env` .

| 变量 | 默认配置 | 用途 |
|---|---|---|
| `DATABASE_URL` | `postgresql://zelong@127.0.0.1:5432/software_final_dev` | API 和 Drizzle 使用的数据库连接 |
| `HOST` | `127.0.0.1` | API 监听地址 |
| `PORT` | `3000` | API 端口 |
| `VITE_API_URL` | `http://127.0.0.1:3000` | 前端请求的 API 地址 |

将 `DATABASE_URL` 和建库命令中的 `zelong` 换成本机 PostgreSQL 用户名 . 已有 `software_final_dev` 时跳过建库 .

```bash
createdb -h 127.0.0.1 -U zelong software_final_dev
```

首次启动前执行迁移 :

```bash
yarn workspace @software-final/api db:migrate
```

可选 : 写入示例设备 `SEED-PT-CT-001` . 重复执行会覆盖这台设备的检定数据 .

```bash
yarn workspace @software-final/api db:seed
```

## 启动

保持 PostgreSQL 运行 , 在两个终端分别执行 :

```bash
# 终端 1
yarn dev:api
```

```bash
# 终端 2
yarn dev:web
```

打开 Vite 输出的地址 , 通常是 <http://localhost:5173/> . <http://127.0.0.1:3000/health> 返回 `"status":"ok"` 表示 API 已启动 , 这个接口不检查数据库连接 .

## 批量导入

支持 UTF-8 编码的 `.csv` 以及 `.xlsx`、`.xls` 文件 . Excel 只读取第一张工作表 . 直接调用 `POST /api/import` 时 , 用 `multipart/form-data` 的 `file` 字段上传文件 .

首行必须包含以下 13 个列名 . 每行填一个实验项目 , 同一台设备的产品编号、基本信息和检测时间保持一致 .

```csv
productNo,productName,manufacturer,model,origin,productionDate,inspectionAt,itemCode,grade,targetPoint,lowerBound,upperBound,measuredValue
DEMO-001,二次压降检测仪,示例厂商,Model-1,中国,2026-01-10,2026-12-16,PT1,100 V,20,19.6,20.4,20
DEMO-001,二次压降检测仪,示例厂商,Model-1,中国,2026-01-10,2026-12-16,CT1,5 A,5,4.90,5.10,4.99
```

日期可填 `YYYY-MM-DD` . 目标点、上下限和实测值填普通数字 , 例如 4.99% 填 `4.99` , Excel 中不要使用百分比格式 .

空文件、表头缺列或扩展名不支持时 , 接口返回 HTTP 400 . 单行格式错误时 , 导入结果给出行号、字段、原因和可识别的产品编号 , 其余行继续处理 . 同一设备的基本信息不一致或项目编号重复时 , 该组不保存 .

同编号导入会替换原有明细 . 如果上例中的 CT1 行因格式错误被跳过 , `DEMO-001` 就只保存 PT1 . 修正后应把两行一起重新导入 .

## 验证

`yarn test` 会先构建各工作区 , 再运行领域规则、应用服务、文件解析和 API 测试 . 只需构建时执行 `yarn build` .

```bash
yarn typecheck
yarn test
```

**仅在测试数据库运行 `db:verify`** . 先确认 `DATABASE_URL` 指向已执行迁移的测试库 . 脚本会覆盖编号为 `VERIFY-PT-CT-001` 的已有设备 , 随后删除这台设备及其实验明细 .

```bash
yarn workspace @software-final/api db:verify
```

手动验收时 , 选中 `db:seed` 写入的 `SEED-PT-CT-001` 或上面导入的 `DEMO-001` , 点击 `预览检测报告` . PT1 和 CT1 的实测值应分别为 `20` 和 `4.99` , 整机合格 . 点击 `打印 / 导出 PDF` , 在浏览器中选择打印机或另存为 PDF .

## 常见问题

| 现象 | 处理 |
|---|---|
| API 端口被占用 | 同时修改 `.env` 中的 `PORT` 和 `VITE_API_URL` , 重启前后端 . |
| 页面显示 `API 未连接` | 访问 API 的 `/health` , 确认 `VITE_API_URL` 使用相同的地址和端口 . |
| API 已连接但读取设备失败 | 检查 PostgreSQL 是否运行 , 用 `DATABASE_URL` 中的账号连接目标数据库 , 确认已经执行迁移 . |
| 迁移失败 | 核对 `DATABASE_URL` 和报错信息 , 修正后重试 . 不要直接删除迁移表或已有数据 . |
