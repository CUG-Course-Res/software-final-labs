# Overview

本仓库不区分 `软件工程与体系结构` 与 `软件工程` 两门课 .

## Project Structure

- [./apps/](./apps/) 可运行应用
- [./packages/](./packages/) 共享软件包
- [./docs/](./docs/) 互感器二次压降检测仪检定信息管理系统

## Quick Start

以下命令均在项目根目录执行 . 已完成配置可直接跳到 [日常启动](#日常启动) .

### 首次配置

建议使用 Node.js 22.12 及以上版本 . 安装 Corepack 并启动本地 PostgreSQL 15 后 , 执行 :

```bash
corepack enable
yarn install --immutable
cp -n .env.example .env
```

检查根目录 `.env` 中的连接信息 . 以下是默认配置 , 请将 `zelong` 替换为本机 PostgreSQL 用户名 . 更改 API 端口时 , 同步修改 `VITE_API_URL` .

```dotenv
DATABASE_URL=postgresql://zelong@127.0.0.1:5432/software_final_dev
HOST=127.0.0.1
PORT=3000
VITE_API_URL=http://127.0.0.1:3000
```

仅在数据库不存在时执行建库命令 , 用户名与 `.env` 保持一致 :

```bash
createdb -h 127.0.0.1 -U zelong software_final_dev
```

执行迁移以创建数据表 :

```bash
yarn workspace @software-final/api db:migrate
```

可选 : 写入示例设备 `SEED-PT-CT-001` . 重复执行会覆盖这台设备的当前数据 .

```bash
yarn workspace @software-final/api db:seed
```

### 日常启动

保持 PostgreSQL 运行 , 在两个终端分别启动 API 和前端 .

```bash
# 终端 1
yarn dev:api
```

```bash
# 终端 2
yarn dev:web
```

打开 Vite 输出的地址 , 通常是 <http://localhost:5173/> . API 健康检查 : <http://127.0.0.1:3000/health> .

### 人工验收

页面应显示 `API 已连接` . 若已写入示例数据 , 在设备记录中选择 `SEED-PT-CT-001` , 点击 `预览检测报告` . 报告应显示 PT1 实测值为 `20` , CT1 为 `4.99` , 两项及整机均合格 .

测试命令、导入格式和故障排查见 [./docs/development/Getting-Started.md](./docs/development/Getting-Started.md) .

## Tech Stack

本节记录选择的技术栈 , 部分选择是 Out of Interest 的 , 没有太深刻的原因 .

- 语言 : TypeScript
- 前端 : React + Vite
- 后端 : Fastify
- 数据库 : PostgreSQL + Drizzle ORM
- 架构 : 轻量级 DDD + 模块化单体
- 工程组织 : Monorepo + Yarn Workspaces
- 包管理 : Yarn Modern 4.19.0 , 使用 `node-modules` 安装模式
