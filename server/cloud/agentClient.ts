const AGENT_URL = process.env.CLOUD_AGENT_URL || 'http://43.173.50.92:9100';
const AGENT_TOKEN = process.env.CLOUD_AGENT_TOKEN || '';

async function agentRequest(method: string, path: string, body?: unknown): Promise<any> {
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${AGENT_TOKEN}`,
    'Content-Type': 'application/json',
  };

  const res = await fetch(`${AGENT_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });

  const data = await res.json() as any;
  if (!res.ok) throw new Error(data.error || `Agent returned ${res.status}`);
  return data;
}

export async function agentCreateInstance(instanceId: string, opts: {
  telegramBotToken: string;
  telegramUserId: string;
  plan: string;
  apiBaseUrl: string;
  apiKey: string;
}): Promise<any> {
  return agentRequest('POST', '/instances', {
    instance_id: instanceId,
    telegram_bot_token: opts.telegramBotToken,
    telegram_user_id: opts.telegramUserId,
    plan: opts.plan,
    api_base_url: opts.apiBaseUrl,
    api_key: opts.apiKey,
  });
}

export async function agentStartInstance(instanceId: string): Promise<any> {
  return agentRequest('POST', `/instances/${instanceId}/start`);
}

export async function agentStopInstance(instanceId: string): Promise<any> {
  return agentRequest('POST', `/instances/${instanceId}/stop`);
}

export async function agentRestartInstance(instanceId: string): Promise<any> {
  return agentRequest('POST', `/instances/${instanceId}/restart`);
}

export async function agentDeleteInstance(instanceId: string): Promise<any> {
  return agentRequest('DELETE', `/instances/${instanceId}`);
}

export async function agentGetInstance(instanceId: string): Promise<any> {
  return agentRequest('GET', `/instances/${instanceId}`);
}

export async function agentGetLogs(instanceId: string, tail = 100): Promise<any> {
  return agentRequest('GET', `/instances/${instanceId}/logs?tail=${tail}`);
}

export async function agentHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${AGENT_URL}/health`, { signal: AbortSignal.timeout(5_000) });
    return res.ok;
  } catch {
    return false;
  }
}
