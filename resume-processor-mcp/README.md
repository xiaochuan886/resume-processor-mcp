# Resume Processor MCP Server

## 📋 项目简介

这是一个专业的简历处理自动化MCP服务器，用于自动化处理邮件中的简历信息。通过浏览器自动化技术，实现邮箱登录、文件夹导航、简历提取、邮件管理等功能，并可与钉钉多维表格无缝集成。

## ✨ 核心功能

- **🔐 邮箱登录** - 自动登录各种邮箱系统
- **📁 文件夹导航** - 智能导航到指定邮件文件夹
- **📄 简历提取** - 从邮件和PDF附件中提取简历信息
- **📧 邮件管理** - 自动移动处理后的邮件
- **🔄 流程编排** - 一键完成整个简历处理流程

## 🚀 快速开始

### 1. 安装依赖

```bash
cd resume-processor-mcp
npm install
```

### 2. 配置MCP客户端

#### Claude Desktop 配置

在 `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) 或 `%APPDATA%\Claude\claude_desktop_config.json` (Windows) 中添加：

```json
{
  "mcpServers": {
    "resume-processor": {
      "command": "node",
      "args": ["C:\\Users\\lujun\\ai-code\\resume-processor-mcp\\index.js"]
    }
  }
}
```

#### 其他MCP客户端配置

```json
{
  "mcpServers": {
    "resume-processor": {
      "command": "node",
      "args": ["/path/to/resume-processor-mcp/index.js"],
      "env": {}
    }
  }
}
```

### 3. 启动服务器

```bash
npm start
```

## 🛠️ 使用方法

### 完整流程处理（推荐）

使用 `process_orchestrate` 工具一键完成整个处理流程：

```json
{
  "tool": "process_orchestrate",
  "parameters": {
    "emailUrl": "https://mail.example.com",
    "username": "your-email@example.com",
    "password": "your-password",
    "folderName": "未处理候选人",
    "targetFolder": "已处理候选人",
    "headless": true
  }
}
```

### 分步骤处理

#### 1. 邮箱登录
```json
{
  "tool": "email_login",
  "parameters": {
    "emailUrl": "https://mail.example.com",
    "username": "your-email@example.com",
    "password": "your-password",
    "headless": true
  }
}
```

#### 2. 文件夹导航
```json
{
  "tool": "folder_navigate",
  "parameters": {
    "sessionData": {...},
    "folderName": "未处理候选人"
  }
}
```

#### 3. 简历提取
```json
{
  "tool": "resume_extract",
  "parameters": {
    "sessionData": {...},
    "emailId": "email-123"
  }
}
```

#### 4. 邮件移动
```json
{
  "tool": "email_move",
  "parameters": {
    "sessionData": {...},
    "emailId": "email-123",
    "targetFolder": "已处理候选人"
  }
}
```

## 📊 输出格式

### 简历信息结构
```json
{
  "success": true,
  "resumeInfo": {
    "name": "张三",
    "position": "前端开发工程师",
    "platform": "BOSS直聘",
    "content": "完整简历文本...",
    "contact": {
      "phone": "13800138000",
      "email": "zhangsan@example.com"
    }
  }
}
```

### 流程编排输出
```json
{
  "success": true,
  "processedCount": 2,
  "processedEmails": [
    {
      "email": {
        "subject": "简历投递 - 张三",
        "sender": "zhangsan@example.com",
        "date": "2024-01-15",
        "id": "email-123"
      },
      "resumeInfo": { ... }
    }
  ]
}
```

## 🔗 与钉钉多维表格集成

处理后的数据可以直接写入钉钉多维表格：

```javascript
// 使用钉钉MCP服务器
const resumeData = await callTool('process_orchestrate', { ... });

for (const item of resumeData.processedEmails) {
  await callTool('dingtalk_table_insert', {
    tableId: 'your-table-id',
    data: {
      '姓名': item.resumeInfo.name,
      '应聘岗位': item.resumeInfo.position,
      '招聘平台': item.resumeInfo.platform,
      '联系电话': item.resumeInfo.contact.phone,
      '邮箱': item.resumeInfo.contact.email,
      '简历内容': item.resumeInfo.content
    }
  });
}
```

## 🏗️ 技术架构

- **浏览器自动化**: Puppeteer
- **MCP协议**: @modelcontextprotocol/sdk
- **PDF解析**: pdf-parse
- **HTML解析**: cheerio
- **网络请求**: node-fetch

## ⚠️ 错误处理

所有工具都包含完善的错误处理机制：

- **LOGIN_FAILED**: 登录失败，检查用户名密码
- **FOLDER_NOT_FOUND**: 文件夹不存在，确认文件夹名称
- **EMAIL_NOT_FOUND**: 邮件不存在，确认邮件ID
- **EXTRACTION_FAILED**: 简历提取失败，检查邮件格式
- **MOVE_FAILED**: 邮件移动失败，检查权限设置
- **ORCHESTRATION_FAILED**: 流程编排失败，检查整体配置

## 🔧 开发指南

### 故障排除

如果遇到问题，请检查：

1. IMAP 连接配置是否正确
2. 邮箱账号权限是否足够
3. 网络连接是否稳定
4. 邮件格式是否符合预期

### 添加新的简历格式支持

1. 扩展 `parseResumeInfo` 方法
2. 添加新的正则表达式匹配规则
3. 更新输出数据结构

## 📝 测试指南

### 1. 基础连接测试

启动服务器后，在MCP客户端中检查工具列表：

```bash
# 应该看到5个工具
- email_login
- folder_navigate  
- resume_extract
- email_move
- process_orchestrate
```

### 2. 邮箱登录测试

```json
{
  "tool": "email_login",
  "parameters": {
    "emailUrl": "https://your-email-system.com",
    "username": "test@example.com",
    "password": "test-password",
    "headless": false
  }
}
```

### 3. 完整流程测试

```json
{
  "tool": "process_orchestrate",
  "parameters": {
    "emailUrl": "https://your-email-system.com",
    "username": "test@example.com", 
    "password": "test-password",
    "folderName": "收件箱",
    "targetFolder": "已处理",
    "headless": false
  }
}
```

## 📄 许可证

MIT License

## 👨‍💻 作者

鲁班 - PromptX工具开发大师

---

## 🆘 故障排除

### 常见问题

1. **服务器启动失败**
   - 检查Node.js版本 (需要 >= 18.0.0)
   - 确认依赖安装完成: `npm install`

2. **登录失败**
   - 检查邮箱URL是否正确
   - 确认用户名密码无误
   - 尝试设置 `headless: false` 查看浏览器行为

3. **简历提取不准确**
   - 检查邮件格式是否支持
   - 查看控制台日志了解解析过程
   - 根据实际邮箱系统调整选择器

4. **MCP连接问题**
   - 确认配置文件路径正确
   - 检查服务器是否正常启动
   - 重启MCP客户端

### 调试模式

启用调试模式查看详细日志：

```bash
npm run dev
```

### 联系支持

如遇到问题，请提供：
- 错误日志
- 使用的邮箱系统类型
- 具体的操作步骤
- 系统环境信息

---

## 📬 IMAP源文件夹配置（重要）

当邮件不在 `INBOX` 时（例如在 `未处理候选人`、`已处理候选人`），请通过环境变量 `SOURCE_FOLDER` 指定源文件夹，确保基于UID的下载与解析在正确的文件夹中进行。

- 查看可用文件夹名称：
  ```bash
  node test-imap.js
  ```
  输出示例：
  ```
  INBOX
  草稿箱
  已发送
  已删除
  垃圾邮件
  广告邮件
  未处理候选人
  已处理候选人
  ```

- 在 `.env` 或运行时设置：
  ```bash
  # .env 文件中
  SOURCE_FOLDER=未处理候选人

  # 或命令行运行时设置（PowerShell）
  $env:SOURCE_FOLDER="未处理候选人"; node test-download-debug.js
  ```

说明：MCP工具处理器会在调用 `imap_get_email`、`imap_attachment_text_online`、`imap_attachment_download` 等功能之前，尝试打开 `SOURCE_FOLDER`（若未设置则回退到 `INBOX`）。