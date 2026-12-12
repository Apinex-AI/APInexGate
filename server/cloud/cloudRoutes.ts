import type { FastifyInstance } from 'fastify';
import { getCustomerSessionUser, getSessionUser } from '../auth.js';
import { db, touchUserLastSeen, nowIso } from '../db.js';
import {
  createCloudInstance, createCloudBilling, getCloudInstance, getUserCloudInstances,
  updateInstanceStatus, softDeleteInstance, logEvent, getInstanceEvents, getCloudBilling,
} from './cloudDb.js';
import {
  agentCreateInstance, agentStartInstance, agentStopInstance,
  agentRestartInstance, agentDeleteInstance, agentGetInstance, agentGetLogs, agentHealth,
} from './agentClient.js';
import { CLOUD_PLANS, type CloudPlanKey } from '../../shared/cloud.js';

const TOKENATION_API_URL = process.env.TOKENATION_API_URL || 'https://tokenation.biz.id/v1';

function requireCustomer(request: any, reply: any) {
  const user = getCustomerSessionUser(request);
  if (!user) {
    reply.code(401).send({ error: 'Unauthorized' });
    return null;
  }
  touchUserLastSeen(user.id);
  return user;
}

export async function registerCloudRoutes(app: FastifyInstance) {

  app.get('/api/user/cloud/health', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const agentOk = await agentHealth();
    reply.send({ agent: agentOk });
  });

  app.get('/api/user/cloud/instances', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const instances = getUserCloudInstances(user.id);
    reply.send({ instances });
  });

  app.post('/api/user/cloud/instances', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;

    const body = request.body as any;
    const plan = (body?.plan || 'starter') as CloudPlanKey;
    const telegramBotToken = body?.telegram_bot_token || '';
    const telegramUserId = body?.telegram_user_id || '';

    if (!CLOUD_PLANS[plan]) {
      reply.code(400).send({ error: 'Invalid plan' });
      return;
    }

    const existing = getUserCloudInstances(user.id);
    if (existing.length >= 1) {
      reply.code(400).send({ error: 'Beta limited to 1 instance per user' });
      return;
    }

    const apiKeyRow = db.prepare("SELECT secret FROM api_keys WHERE user_id = ? AND status = 'active' LIMIT 1").get(user.id) as any;
    const userApiKey = apiKeyRow?.secret || '';
    if (!userApiKey) {
      reply.code(400).send({ error: 'Create an API key first before deploying a cloud instance' });
      return;
    }

    const instance = createCloudInstance(user.id, plan, telegramBotToken, telegramUserId);
    createCloudBilling(instance.id, CLOUD_PLANS[plan].priceIdr);

    try {
      await agentCreateInstance(instance.id, {
        telegramBotToken,
        telegramUserId,
        plan,
        apiBaseUrl: TOKENATION_API_URL,
        apiKey: userApiKey,
      });
      updateInstanceStatus(instance.id, 'running');
      logEvent(instance.id, 'deployed', 'Hermes agent container started');
    } catch (err: any) {
      updateInstanceStatus(instance.id, 'error', err.message);
      logEvent(instance.id, 'deploy_failed', err.message);
    }

    const updated = getCloudInstance(instance.id);
    reply.code(201).send({ instance: updated });
  });

  app.get('/api/user/cloud/instances/:id', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) {
      reply.code(404).send({ error: 'Not found' });
      return;
    }
    const billing = getCloudBilling(instanceId);
    const events = getInstanceEvents(instanceId);
    reply.send({ instance, billing, events });
  });

  app.post('/api/user/cloud/instances/:id/start', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentStartInstance(instanceId);
      updateInstanceStatus(instanceId, 'running');
      logEvent(instanceId, 'started', 'Instance started by user');
      reply.send({ instance: getCloudInstance(instanceId) });
    } catch (err: any) {
      updateInstanceStatus(instanceId, 'error', err.message);
      reply.code(502).send({ error: err.message });
    }
  });

  app.post('/api/user/cloud/instances/:id/stop', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentStopInstance(instanceId);
      updateInstanceStatus(instanceId, 'stopped');
      logEvent(instanceId, 'stopped', 'Instance stopped by user');
      reply.send({ instance: getCloudInstance(instanceId) });
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  app.post('/api/user/cloud/instances/:id/restart', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentRestartInstance(instanceId);
      updateInstanceStatus(instanceId, 'running');
      logEvent(instanceId, 'restarted', 'Instance restarted by user');
      reply.send({ instance: getCloudInstance(instanceId) });
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  app.delete('/api/user/cloud/instances/:id', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentDeleteInstance(instanceId);
    } catch {}
    softDeleteInstance(instanceId);
    logEvent(instanceId, 'deleted', 'Instance deleted by user');
    reply.send({ deleted: true });
  });

  app.get('/api/user/cloud/instances/:id/logs', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      const tail = (request.query as any)?.tail || 100;
      const data = await agentGetLogs(instanceId, tail);
      reply.send(data);
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  app.get('/api/user/cloud/instances/:id/refresh', async (request, reply) => {
    const user = requireCustomer(request, reply);
    if (!user) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance || instance.user_id !== user.id) return reply.code(404).send({ error: 'Not found' });

    try {
      const data = await agentGetInstance(instanceId);
      if (data.status) updateInstanceStatus(instanceId, data.status);
      reply.send({ instance: getCloudInstance(instanceId) });
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  function requireAdmin(request: any, reply: any) {
    const user = getSessionUser(request);
    if (!user) {
      reply.code(401).send({ error: 'Unauthorized' });
      return null;
    }
    return user;
  }

  app.get('/api/admin/cloud/instances', async (request, reply) => {
    const admin = requireAdmin(request, reply);
    if (!admin) return;

    const instances = db.prepare(`
      SELECT i.*, u.email, u.name AS user_name,
        b.price_idr, b.current_period_start, b.current_period_end, b.suspended
      FROM cloud_instances i
      LEFT JOIN users u ON u.id = i.user_id
      LEFT JOIN cloud_instance_billing b ON b.instance_id = i.id
      WHERE i.deleted_at IS NULL
      ORDER BY i.created_at DESC
    `).all();

    reply.send({ instances });
  });

  app.get('/api/admin/cloud/instances/:id', async (request, reply) => {
    const admin = requireAdmin(request, reply);
    if (!admin) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance) return reply.code(404).send({ error: 'Not found' });

    const billing = getCloudBilling(instanceId);
    const events = getInstanceEvents(instanceId, 100);
    const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(instance.user_id) as any;

    reply.send({ instance, billing, events, user });
  });

  app.post('/api/admin/cloud/instances/:id/stop', async (request, reply) => {
    const admin = requireAdmin(request, reply);
    if (!admin) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentStopInstance(instanceId);
      updateInstanceStatus(instanceId, 'stopped');
      logEvent(instanceId, 'admin_stopped', `Stopped by admin`);
      reply.send({ ok: true });
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  app.post('/api/admin/cloud/instances/:id/start', async (request, reply) => {
    const admin = requireAdmin(request, reply);
    if (!admin) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance) return reply.code(404).send({ error: 'Not found' });

    try {
      await agentStartInstance(instanceId);
      updateInstanceStatus(instanceId, 'running');
      logEvent(instanceId, 'admin_started', `Started by admin`);
      reply.send({ ok: true });
    } catch (err: any) {
      reply.code(502).send({ error: err.message });
    }
  });

  app.delete('/api/admin/cloud/instances/:id', async (request, reply) => {
    const admin = requireAdmin(request, reply);
    if (!admin) return;
    const { id: instanceId } = request.params as any;
    const instance = getCloudInstance(instanceId);
    if (!instance) return reply.code(404).send({ error: 'Not found' });

    try { await agentDeleteInstance(instanceId); } catch {}
    softDeleteInstance(instanceId);
    logEvent(instanceId, 'admin_deleted', `Deleted by admin`);
    reply.send({ ok: true });
  });
}
