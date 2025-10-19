#!/usr/bin/env node

/**
 * MCP客户端配置同步工具
 *
 * 用于在HTTP模式下同步MCP客户端的环境变量配置
 *
 * 使用方法:
 * node scripts/sync-client-config.js <mcp-config-file>
 *
 * 作者: 鲁班 - PromptX工具开发大师
 * 版本: 2.0.0
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 解析MCP客户端配置文件
 */
function parseMcpConfig(configPath) {
  try {
    const configContent = fs.readFileSync(configPath, 'utf8');
    const config = JSON.parse(configContent);
    return config;
  } catch (error) {
    console.error('[Config] 读取配置文件失败:', error.message);
    return null;
  }
}

/**
 * 提取环境变量配置
 */
function extractEnvConfig(mcpConfig) {
  const envVars = {};

  // 遍历所有MCP服务器配置
  if (mcpConfig.mcpServers) {
    for (const [serverName, serverConfig] of Object.entries(mcpConfig.mcpServers)) {
      if (serverConfig.env) {
        console.log(`[Config] 找到服务器配置: ${serverName}`);
        Object.assign(envVars, serverConfig.env);
      }

      // 如果是resume-processor服务器，优先使用其配置
      if (serverName === 'resume-processor' && serverConfig.env) {
        console.log('[Config] 使用resume-processor服务器的环境变量配置');
        return serverConfig.env;
      }
    }
  }

  return envVars;
}

/**
 * 同步环境变量到HTTP服务器
 */
async function syncEnvToServer(envVars, serverUrl) {
  try {
    const response = await fetch(`${serverUrl}/config/env`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        env: envVars,
        merge: true // 合并模式，保留现有配置
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP错误: ${response.status}`);
    }

    const result = await response.json();
    console.log('[Config] 环境变量同步成功:', result.message);
    console.log('[Config] 更新的变量:', result.updated);

    return result;
  } catch (error) {
    console.error('[Config] 环境变量同步失败:', error.message);
    return null;
  }
}

/**
 * 检查HTTP服务器是否运行
 */
async function checkServerHealth(serverUrl) {
  try {
    const response = await fetch(`${serverUrl}/health`);
    if (response.ok) {
      const health = await response.json();
      console.log('[Config] 服务器健康状态:', health.status);
      return true;
    }
    return false;
  } catch (error) {
    console.error('[Config] 服务器健康检查失败:', error.message);
    return false;
  }
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log('[Config] 使用方法: node scripts/sync-client-config.js <mcp-config-file>');
    console.log('[Config] 示例: node scripts/sync-client-config.js ~/.config/claude/claude_desktop_config.json');
    process.exit(1);
  }

  const configPath = args[0];
  const serverUrl = args[1] || 'http://localhost:3352';

  console.log('[Config] 开始同步MCP客户端配置...');
  console.log(`[Config] 配置文件: ${configPath}`);
  console.log(`[Config] 服务器地址: ${serverUrl}`);

  // 检查配置文件是否存在
  if (!fs.existsSync(configPath)) {
    console.error(`[Config] 配置文件不存在: ${configPath}`);
    process.exit(1);
  }

  // 检查服务器是否运行
  console.log('[Config] 检查服务器状态...');
  const serverHealthy = await checkServerHealth(serverUrl);
  if (!serverHealthy) {
    console.error('[Config] 服务器未运行，请先启动MCP服务器');
    process.exit(1);
  }

  // 解析配置文件
  console.log('[Config] 解析配置文件...');
  const mcpConfig = parseMcpConfig(configPath);
  if (!mcpConfig) {
    process.exit(1);
  }

  // 提取环境变量
  console.log('[Config] 提取环境变量配置...');
  const envVars = extractEnvConfig(mcpConfig);
  if (Object.keys(envVars).length === 0) {
    console.log('[Config] 未找到环境变量配置');
    process.exit(0);
  }

  console.log('[Config] 找到的环境变量:', Object.keys(envVars));

  // 同步到服务器
  console.log('[Config] 同步环境变量到服务器...');
  const result = await syncEnvToServer(envVars, serverUrl);

  if (result) {
    console.log('[Config] 配置同步完成！');
    process.exit(0);
  } else {
    console.error('[Config] 配置同步失败');
    process.exit(1);
  }
}

// 运行主函数
main().catch(error => {
  console.error('[Config] 同步过程中发生错误:', error);
  process.exit(1);
});