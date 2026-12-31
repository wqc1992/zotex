import * as http from 'node:http';
import * as https from 'node:https';
import type { ZotexConfig } from './config';

function requestZotero(serverUrl: string, path: string, payload?: object): Promise<string> {
  let url: URL;
  try {
    url = new URL(serverUrl + '/better-bibtex' + path);
  } catch {
    throw new Error('请检查 zotex.serverUrl 是否为有效的 Zotero 服务地址。');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('zotex.serverUrl 仅支持 HTTP 或 HTTPS。');
  }

  const transport = url.protocol === 'https:' ? https : http;
  const body = payload ? JSON.stringify(payload) : undefined;
  const method = body ? 'POST' : 'GET';

  // Only exports have a deadline. The picker waits for user input.
  const signal = body ? AbortSignal.timeout(30_000) : undefined;
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error(signal?.aborted
      ? 'Zotero 导出 Bib 条目超时（30 秒），请稍后重试。'
      : '无法连接 Zotero 或连接中断，请检查 Zotero、Better BibTeX 和 zotex.serverUrl。'));
    const request = transport.request(url, { method, signal }, response => {
      response.on('error', failed);
      const status = response.statusCode ?? 0;
      if (status < 200 || status >= 300) {
        response.resume();
        reject(new Error(`Zotero 请求失败（HTTP ${status}）。`));
        return;
      }

      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve(text));
    });
    request.on('error', failed);
    if (body) {
      request.setHeader('Content-Type', 'application/json');
      request.setHeader('Content-Length', Buffer.byteLength(body));
    }
    request.end(body);
  });
}

export async function pickCiteKeys(selected: boolean, config: ZotexConfig) {
  // Pandoc is only the wire format for the Better BibTeX picker.
  const params = new URLSearchParams({ format: 'pandoc', brackets: '1' });
  if (config.minimizeAfterPicking) {
    params.set('minimize', 'true');
  }
  if (selected) {
    params.set('selected', 'true');
  }
  const body = await requestZotero(config.serverUrl, `/cayw?${params}`);
  const keys = Array.from(body.matchAll(/@([^\s,;\]]+)/g), match => match[1]);
  if (!keys.length && body.trim() && body.trim() !== '[]') {
    throw new Error('未能识别 Zotero 返回的引用键，请检查 Better BibTeX。');
  }
  return keys;
}

export async function getBibliography(serverUrl: string, keys: string[], format: string) {
  const body = await requestZotero(serverUrl, '/json-rpc', {
    jsonrpc: '2.0', id: 1, method: 'item.export', params: [keys, format],
  });
  let response: { result?: string; error?: { message: string } };
  try {
    response = JSON.parse(body);
  } catch {
    throw new Error('Zotero 返回了无效的 JSON 数据。');
  }
  if (response?.error || typeof response?.result !== 'string' || !response.result.trim()) {
    throw new Error('Zotero 导出失败。' + (response?.error?.message || '未返回 Bib 条目，请检查文献选择。'));
  }
  return response.result.trim();
}
