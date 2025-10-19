# Resume Processor MCP Server

[![MCP Protocol](https://img.shields.io/badge/MCP-Protocol-blue)](https://modelcontextprotocol.io)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

一个专业的简历处理自动化MCP服务器，通过IMAP协议自动处理邮箱中的简历邮件和PDF附件，支持在线解析和本地下载两种模式。

## ✨ 核心功能

- 📧 **IMAP邮件处理** - 连接各种IMAP邮箱服务器
- 📄 **PDF简历解析** - 在线或本地解析PDF附件内容
- 📁 **文件夹管理** - 智能导航和管理邮箱文件夹
- 🔄 **流程自动化** - 一键完成邮件获取→解析→归档流程
- 🌐 **HTTP传输** - 支持HTTP和stdio双传输模式
- 📊 **信息提取** - 自动提取姓名、联系方式、应聘岗位等关键信息

## 🚀 快速开始

### 1. 安装依赖

```bash
cd resume-processor-mcp
npm install
```

### 2. 环境配置

复制 `.env.example` 到 `.env` 并配置邮箱信息：

```bash
cp .env.example .env
```

```env
# IMAP邮箱配置
IMAP_HOST=imap.qiye.163.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=xiaochuan@massifbio.cn
IMAP_PASSWORD=your-password

# 文件夹配置
SOURCE_FOLDER=未处理候选人
TARGET_FOLDER=已处理候选人

# 下载配置
PDF_DOWNLOAD_PATH=./downloads/pdfs
PDF_PROCESSING_MODE=online

# 服务器配置
TRANSPORT_MODE=both
HTTP_HOST=localhost
HTTP_PORT=3352
```

### 3. MCP客户端配置

#### 方式1: HTTP连接（推荐）

```json
{
  "mcpServers": {
    "resume-processor": {
      "url": "http://localhost:3352/mcp",
      "env": {
        "IMAP_USER": "xiaochuan@massifbio.cn",
        "IMAP_PASSWORD": "your-password",
        "IMAP_HOST": "imap.qiye.163.com",
        "SOURCE_FOLDER": "未处理候选人",
        "TARGET_FOLDER": "已处理候选人"
      }
    }
  }
}
```

#### 方式2: stdio连接

```json
{
  "mcpServers": {
    "resume-processor": {
      "command": "node",
      "args": ["C:\\Users\\lujun\\ai-code\\resume-processor-mcp\\index.js"],
      "env": {
        "IMAP_USER": "xiaochuan@massifbio.cn",
        "IMAP_PASSWORD": "your-password",
        "IMAP_HOST": "imap.qiye.163.com"
      }
    }
  }
}
```

### 4. 启动服务器

```bash
# 启动服务器
node index.js

# 或使用npm scripts
npm start
```

服务器启动后会显示：
```
[Server] Resume Processor MCP Server v2.0.0 启动成功！
[Server] HTTP端点: http://localhost:3352/mcp
[Server] 健康检查: http://localhost:3352/health
```

## 🛠️ 可用工具

### 邮件管理工具

#### 1. `imap_connect` - 连接邮箱
```json
{
  "tool": "imap_connect",
  "parameters": {}
}
```

#### 2. `imap_folders` - 获取文件夹列表
```json
{
  "tool": "imap_folders",
  "parameters": {}
}
```

#### 3. `imap_search` - 搜索邮件
```json
{
  "tool": "imap_search",
  "parameters": {
    "folderName": "未处理候选人",
    "criteria": ["UNSEEN"]
  }
}
```

#### 4. `imap_get_email` - 获取完整邮件信息
```json
{
  "tool": "imap_get_email",
  "parameters": {
    "uid": "123"
  }
}
```

#### 5. `imap_move` - 移动邮件
```json
{
  "tool": "imap_move",
  "parameters": {
    "uid": "123",
    "targetFolder": "已处理候选人"
  }
}
```

### PDF处理工具

#### 6. `imap_attachment_text_online` - 在线解析PDF
```json
{
  "tool": "imap_attachment_text_online",
  "parameters": {
    "uid": "123",
    "filename": "简历.pdf"
  }
}
```

#### 7. `imap_attachment_download` - 下载PDF到本地
```json
{
  "tool": "imap_attachment_download",
  "parameters": {
    "uid": "123",
    "filename": "简历.pdf"
  }
}
```

#### 8. `imap_attachment_text_local` - 读取本地PDF
```json
{
  "tool": "imap_attachment_text_local",
  "parameters": {
    "uid": "123",
    "filename": "简历.pdf"
  }
}
```

### 流程编排工具

#### 9. `imap_orchestrate` - 一键处理流程
```json
{
  "tool": "imap_orchestrate",
  "parameters": {
    "folderName": "未处理候选人",
    "targetFolder": "已处理候选人"
  }
}
```

## 📊 输出格式

### 邮件信息
```json
{
  "uid": "123",
  "subject": "简历投递 - 张三",
  "from": "zhangsan@example.com",
  "to": "hr@company.com",
  "date": "2024-01-15T10:30:00Z",
  "text": "邮件正文内容...",
  "html": "<html>邮件HTML内容...</html>",
  "attachments": [
    {
      "filename": "张三_前端开发_简历.pdf",
      "contentType": "application/pdf",
      "size": 245760
    }
  ]
}
```

### PDF解析结果
```json
{
  "success": true,
  "data": {
    "uid": "123",
    "attachments": [
      {
        "filename": "张三_前端开发_简历.pdf",
        "text": "张三\n前端开发工程师\n3年经验\n\n联系方式：\n电话：13800138000\n邮箱：zhangsan@example.com\n\n教育背景：\n...",
        "processingMode": "online"
      }
    ]
  }
}
```

### 流程编排结果
```json
{
  "success": true,
  "uid": "123",
  "sourceFolder": "未处理候选人",
  "targetFolder": "已处理候选人",
  "moved": true,
  "email": {
    "uid": "123",
    "subject": "简历投递 - 张三",
    "from": "zhangsan@example.com",
    "date": "2024-01-15T10:30:00Z",
    "attachments": [...]
  },
  "pdf": {
    "attachments": [
      {
        "filename": "张三_前端开发_简历.pdf",
        "text": "完整的简历文本内容..."
      }
    ]
  }
}
```

## 🏗️ 技术架构

- **MCP协议**: @modelcontextprotocol/sdk v1.20.0
- **IMAP客户端**: node-imap
- **PDF解析**: pdf-parse
- **HTTP服务器**: Express.js
- **传输层**: StreamableHTTPServerTransport + StdioServerTransport

## 🔧 配置选项

### 环境变量说明

| 变量名 | 必需 | 默认值 | 说明 |
|--------|------|--------|------|
| `IMAP_HOST` | ✅ | - | IMAP服务器地址 |
| `IMAP_PORT` | ❌ | 993 | IMAP端口 |
| `IMAP_SECURE` | ❌ | true | 是否使用SSL |
| `IMAP_USER` | ✅ | - | 邮箱用户名 |
| `IMAP_PASSWORD` | ✅ | - | 邮箱密码 |
| `SOURCE_FOLDER` | ❌ | INBOX | 源文件夹 |
| `TARGET_FOLDER` | ❌ | 已处理简历 | 目标文件夹 |
| `PDF_DOWNLOAD_PATH` | ❌ | ./downloads/pdfs | PDF下载路径 |
| `PDF_PROCESSING_MODE` | ❌ | online | 处理模式：online/download |
| `TRANSPORT_MODE` | ❌ | stdio | 传输模式：stdio/http/both |
| `HTTP_HOST` | ❌ | localhost | HTTP服务器地址 |
| `HTTP_PORT` | ❌ | 3352 | HTTP服务器端口 |

### 支持的邮箱系统

- ✅ 网易企业邮箱
- ✅ 腾讯企业邮箱
- ✅ Gmail
- ✅ Outlook
- ✅ 任何标准IMAP邮箱系统

## 🔍 故障排除

### 常见问题

#### 1. 连接失败
```
错误: IMAP连接超时
解决: 检查IMAP_HOST、IMAP_PORT、IMAP_SECURE配置
```

#### 2. 登录失败
```
错误: 认证失败
解决: 检查IMAP_USER和IMAP_PASSWORD是否正确
```

#### 3. 文件夹不存在
```
错误: 邮箱文件夹不存在
解决: 使用imap_folders工具查看可用文件夹列表
```

#### 4. PDF解析失败
```
错误: 未找到PDF附件
解决: 确认邮件中包含PDF附件，检查filename参数
```

### 调试模式

启用详细日志：
```bash
DEBUG=true node index.js
```

检查服务器状态：
```bash
curl http://localhost:3352/health
```

## 📝 更新日志

### v2.0.0 (2024-01-16)
- ✨ 新增HTTP传输模式支持
- ✨ 新增StreamableHTTPServerTransport
- 🔧 优化IMAP连接稳定性
- 🐛 修复SSE协议兼容性问题
- 📚 完善文档和配置示例

### v1.0.0 (2024-01-15)
- 🎉 初始版本发布
- ✨ 支持IMAP邮件处理
- ✨ 支持PDF简历解析
- ✨ 支持流程自动化

## 📄 许可证

MIT License

## 👨‍💻 作者

鲁班 - PromptX工具开发大师

---

## 🆘 支持

如遇问题，请提供：

1. **错误日志** - 服务器输出的完整错误信息
2. **配置信息** - 环境变量配置（隐藏敏感信息）
3. **邮箱系统** - 使用的邮箱类型（企业邮箱/Gmail等）
4. **操作步骤** - 具体的工具调用参数

**快速诊断命令：**
```bash
# 检查IMAP连接
node -e "
const Imap = require('imap');
const config = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASSWORD,
  host: process.env.IMAP_HOST,
  port: 993,
  tls: true
};
const client = new Imap(config);
client.once('ready', () => console.log('IMAP连接成功'));
client.once('error', (err) => console.error('IMAP连接失败:', err.message));
client.connect();
"
```