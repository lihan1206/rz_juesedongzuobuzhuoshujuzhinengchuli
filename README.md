# 角色动作捕捉数据智能处理与分析系统

## 技术栈
- Frontend: React + TypeScript + Ant Design + Chart.js + Three.js
- Backend: FastAPI + SQLAlchemy + Pandas + NumPy
- Database: PostgreSQL

## 启动指南
1. 确保 Docker Desktop 已启动。
2. 在项目根目录执行：`docker compose up --build`
3. 等待数据库、后端、前端全部启动完成。

## 服务地址
- 前端: http://localhost:3000
- 后端健康检查: http://localhost:8000/health
- 后端接口文档: http://localhost:8000/docs
- 数据库: localhost:15432

## 默认账号
- 管理员: `admin@motionlab.cn`
- 密码: `123456`

## 功能说明
- 用户注册与登录
- 项目管理
- CSV / BVH 文件上传
- 文件解析与预处理
- 动作曲线、轨迹图和简化骨架 3D 预览
- 基于规则的动作分析与报告生成
