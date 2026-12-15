# Overview

本仓库不区分 `软件工程与体系结构` 与 `软件工程` 两门课 .

## Project Structure

- [./apps/](./apps/) 可运行应用
- [./packages/](./packages/) 共享软件包
- [./docs/](./docs/) 互感器二次压降检测仪检定信息管理系统

## Tech Stack

本节记录选择的技术栈 , 部分选择是 Out of Interest 的 , 没有太深刻的原因 .

- 语言 : TypeScript
- 前端 : React + Vite
- 后端 : Fastify
- 数据库 : PostgreSQL + Drizzle ORM
- 架构 : 轻量级 DDD + 模块化单体
- 工程组织 : Monorepo + Yarn Workspaces
- 包管理 : Yarn Modern 4.19.0 , 使用 `node-modules` 安装模式
