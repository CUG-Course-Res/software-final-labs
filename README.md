# Overview

本仓库不区分 `软件工程与体系结构` 与 `软件工程` 两门课 . 项目名称是 **互感器二次压降检测仪检定信息管理系统** .

## Project Structure

- [./apps/](./apps/) : 可运行应用
- [./packages/](./packages/) : 共享软件包
- [./docs/](./docs/) : 项目理解、体系化设计图、领域设计、开发指南与提交要求
- [./example/](./example/) : CSV 与 XLSX 导入示例

## Quick Start

1. 启动后端服务

   ```bash
   # 终端 1，在项目根目录执行
   yarn dev:api
   ```

2. 启动前端

   ```bash
   # 终端 2
   yarn dev:web
   ```

Vite 默认地址为 <http://localhost:5173/> . API 健康检查地址为 <http://127.0.0.1:3000/health> .

### Verify

页面应显示 `API 已连接` . 如果已写入示例数据 , 选择设备 `SEED-PT-CT-001` , 点击 `预览检测报告` . PT1 的实测值应为 `20` , CT1 为 `4.99` , 两项及整机均合格 .

点击 `打印 / 导出 PDF` , 在浏览器打印预览中核对产品编号和两条实验明细 .

测试命令、导入格式和故障排查见 [./docs/development/Getting-Started.md](./docs/development/Getting-Started.md) .

## Environment

1. Node.js

   ```bash
   # 要求 Node.js >= 22.12
   node --version
   ```

2. Corepack

   ```bash
   corepack --version
   corepack enable
   ```

3. Yarn

   ```bash
   # 要求 Yarn 4.19.0
   yarn --version
   yarn install --immutable
   ```

4. PostgreSQL

   ```bash
   # 要求 PostgreSQL 15
   psql --version
   pg_isready -h 127.0.0.1
   ```

5. 创建 `.env`

   ```bash
   cp -n .env.example .env
   ```

   ```dotenv
   # 将 zelong 换成本机 PostgreSQL 用户名
   DATABASE_URL=postgresql://zelong@127.0.0.1:5432/software_final_dev
   HOST=127.0.0.1
   PORT=3000
   VITE_API_URL=http://127.0.0.1:3000
   ```

6. 创建数据库

   ```bash
   # 数据库已存在时跳过
   # 将 zelong 换成本机 PostgreSQL 用户名
   createdb -h 127.0.0.1 -U zelong software_final_dev
   ```

7. 执行迁移和种子

   ```bash
   yarn workspace @software-final/api db:migrate
   yarn workspace @software-final/api db:seed
   ```

## Tech Stack

本节记录选择的技术栈 , 部分选择是 Out of Interest 的 , 没有太深刻的原因 .

- 语言 : TypeScript
- 前端 : React + Vite
- 后端 : Fastify
- 数据库 : PostgreSQL + Drizzle ORM
- 架构 : 轻量级 DDD + 模块化单体
- 工程组织 : Monorepo + Yarn Workspaces
- 包管理 : Yarn Modern 4.19.0 , 使用 `node-modules` 安装模式
