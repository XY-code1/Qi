# 启 · AI Teacher Agent

> 启发思考，而不只是提供答案。

**启（Qi）** 是一个面向学生、家长与教研运营人员的数字人 AI 教师系统。项目融合实时数字人、学习诊断、个性化学习路径、互动课堂、错题管理、家长咨询与长期记忆，尝试构建完整的 AI 教学闭环。

## 核心能力

- **实时数字人课堂**：支持语音/视频模式、实时信令、语音打断、文本驱动与会话生命周期管理。
- **智能学习诊断**：按学科与年级定位薄弱知识点，并生成诊断结果。
- **个性化学习路径**：结合知识图谱、掌握度和前置关系规划学习顺序。
- **互动教学课堂**：支持讲解、提问、练习、追问、纠错与课堂板书状态。
- **错题与学情报告**：沉淀练习结果、错题记录、学习进度及阶段总结。
- **家长咨询**：提供基于学生学习记录的家长侧学情沟通入口。
- **联系人和文字聊天**：可创建不同人设，通过 OpenAI 兼容接口进行文字交流。
- **长期记忆**：保存会话消息，异步生成滚动摘要，并在后续会话中按需注入。
- **权限与运营配置**：包含学生、家长、运营角色，以及可视化服务配置台。

## 技术架构

```mermaid
flowchart LR
    Browser[Vue 3 Web] -->|HTTP / WebSocket| Server[Express + TypeScript]
    Server --> Edu[教育智能体]
    Server --> Live[实时会话服务]
    Server --> Memory[长期记忆服务]
    Edu --> DB[(SQLite)]
    Live --> DB
    Memory --> DB
    Live --> Vidu[Vidu S1 Live]
    Browser <-->|RTC 媒体| AliRTC[阿里云 AliRTC]
    Memory --> LLM[OpenAI 兼容模型]
```

| 层级 | 技术 |
| --- | --- |
| 前端 | Vue 3、TypeScript、Vue Router、Vite |
| 后端 | Node.js 20+、Express、TypeScript、WebSocket |
| 数据 | SQLite、better-sqlite3 |
| 实时数字人 | Vidu S1 Live、阿里云 AliRTC |
| 大模型 | OpenAI 兼容接口（可接入 DeepSeek 等服务） |
| 测试 | Node.js 集成测试、Playwright UI Simulation |

## 项目结构

```text
.
├─ code/
│  ├─ server/          # Express API、教育领域服务、信令与记忆服务
│  ├─ web/             # Vue 3 前端
│  ├─ tests/           # UI Simulation 测试
│  ├─ scripts/         # 校验与辅助脚本
│  └─ docker-compose.yml
├─ all_docs/           # 需求、设计、计划、测试与运维文档
├─ _reference/         # 参考材料
├─ start.bat           # Windows 一键启动
└─ stop.bat            # Windows 一键停止
```

## 快速开始

### 环境要求

- Node.js 20 或更高版本
- npm
- Chrome 或 Edge（实时音视频体验推荐）
- 真实数字人通话需要有效的 Vidu API Key 和可用额度

本项目的数字人渲染、ASR、TTS 与口型生成在云端完成，本机不需要 CUDA、Python 或本地模型权重。

### Windows 一键启动

双击仓库根目录的 `start.bat`。脚本会检查 Node.js、安装依赖、构建前端并启动服务。

启动后访问：

- 应用首页：<http://localhost:8787>
- 登录页面：<http://localhost:8787/login>
- 服务配置：<http://localhost:8787/setup>
- 权限管理：<http://localhost:8787/admin>

默认运营账号：

```text
账号：ops
密码：ops123456
```

首次登录后请及时修改或创建新的运营账号。

### 命令行启动

```bash
cd code
npm install
npm run build
npm start
```

开发模式需要分别启动后端与前端：

```bash
# 终端 1：后端 http://localhost:8787
npm run dev:server

# 终端 2：前端 http://localhost:5180
npm run dev:web
```

## 服务配置

复制环境变量模板：

```bash
cd code
cp .env.example .env
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

主要配置项：

| 变量 | 用途 | 是否必需 |
| --- | --- | --- |
| `VIDU_API_KEY` | Vidu 实时数字人 API Key | 真实数字人通话必需 |
| `VIDU_BASE_URL` | Vidu REST API 地址 | 默认已提供 |
| `VIDU_WS_BASE_URL` | Vidu WebSocket 地址 | 默认已提供 |
| `OPENAI_BASE_URL` | OpenAI 兼容接口地址 | 文字聊天和记忆摘要需要 |
| `OPENAI_API_KEY` | 大模型 API Key | 文字聊天和记忆摘要需要 |
| `OPENAI_MODEL` | 模型名称 | 文字聊天和记忆摘要需要 |
| `PUBLIC_BASE_URL` | 公网可访问地址 | 音色克隆需要 |
| `ACCESS_TOKEN` | 机器 API Bearer Token | 可选 |
| `DATA_DIR` | SQLite 与上传文件目录 | 可选 |

也可以登录后通过 `/setup` 配置。配置台将密钥写入 `DATA_DIR/ops.env`，页面和接口不会回显密钥明文。

> 不要把 `.env`、`ops.env`、SQLite 数据库或真实 API Key 提交到 Git。仓库已经通过 `.gitignore` 排除这些文件。

## 常用命令

在 `code/` 目录执行：

```bash
npm run build                 # 前端类型检查与生产构建
npm run smoke                 # Live 主链路冒烟测试
npm run test:edu-contract     # 教育接口契约测试
npm run test:edu-w2           # 学习路径测试
npm run test:edu-w3           # 课堂流程测试
npm run verify:uisim          # Playwright UI Simulation
npm run verify:all            # 完整验证链
```

## Docker

```bash
cd code
docker compose up --build
```

默认服务端口为 `8787`，数据目录通过 Docker Volume 持久化。

## 长期记忆机制

1. 会话过程中的用户和数字人消息写入 SQLite。
2. 会话结束后，后台 Worker 异步生成摘要，不阻塞挂断流程。
3. 摘要按联系人隔离；没有联系人时按音色隔离。
4. 下一次创建会话时，可将滚动记忆注入数字人人设。
5. 用户可以在“历史”页面查看、编辑、重新生成或删除记忆。

长期记忆落库默认启用；自动摘要需要配置 OpenAI 兼容模型。

## 文档

- [运行工程说明](code/README.md)
- [完整研发文档](all_docs/README.md)
- [项目进度](PROGRESS.md)
- [端口说明](all_docs/ports.md)
- [会话交接记录](all_docs/session-handoff.md)

## 安全说明

- 生产环境必须修改默认账号并设置访问控制。
- API Key 仅应保存在服务端环境变量或配置台生成的 `ops.env` 中。
- 音色克隆上传地址需要公网可达，部署时应额外设置访问限制、文件大小限制和清理策略。
- SQLite 适合单机和中小规模部署；多实例部署需要外置数据库、共享任务队列及会话协调服务。

## 项目定位

当前项目适合：

- AI 教育产品原型验证
- 数字人课堂交互研究
- 个性化学习路径实验
- 家校沟通和学情分析演示
- Vidu、AliRTC 与大模型集成参考

## License

项目包声明采用 MIT License。正式对外分发前，建议在仓库根目录补充完整的 `LICENSE` 文件，并确认使用到的第三方服务、素材与 SDK 授权条款。
