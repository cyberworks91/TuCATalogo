import bcrypt from 'bcryptjs';

interface Env {
  DB?: {
    prepare: (sql: string) => {
      bind: (...params: any[]) => {
        all: () => Promise<{ results: any[] }>;
      };
    };
  };
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_DATABASE_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  SESSION_SECRET?: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

const b64urlDecode = (input: string): Uint8Array => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const verifyToken = async (authHeader: string | null, secret: string): Promise<{ id: string; role?: string } | null> => {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !secret) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sig = b64urlDecode(parts[2]);
    const valid = await crypto.subtle.verify('HMAC', key, sig as unknown as BufferSource, data);
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    if (!payload.id) return null;
    return { id: String(payload.id), role: payload.role };
  } catch {
    return null;
  }
};

async function executeD1(env: Env, sql: string, params: any[] = []): Promise<any[]> {
  if (env && env.DB) {
    const res = await env.DB.prepare(sql).bind(...params).all();
    return res.results || [];
  }
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const databaseId = env.CLOUDFLARE_DATABASE_ID;
  const apiToken = env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !databaseId || !apiToken) {
    throw new Error('Base de datos D1 no configurada en Cloudflare Pages');
  }
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ sql, params })
  });
  const data: any = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.errors?.[0]?.message || 'Error en consulta D1');
  }
  return data?.result?.[0]?.results || [];
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: `Method ${request.method} not allowed. Use POST.` }), {
      status: 405,
      headers: { ...JSON_HEADERS, 'Allow': 'POST' }
    });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Cuerpo JSON inválido' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  try {
    const secret = env.SESSION_SECRET || '';
    const caller = await verifyToken(request.headers.get('authorization'), secret);
    const bodyUserId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const targetId = caller?.id || bodyUserId;
    if (!targetId) {
      return new Response(JSON.stringify({ error: 'Usuario no identificado' }), {
        status: 401,
        headers: JSON_HEADERS
      });
    }

    const userRows = await executeD1(env, 'SELECT id FROM profiles WHERE id = ? LIMIT 1', [targetId]);
    if (!userRows || userRows.length === 0) {
      return new Response(JSON.stringify({ error: 'Usuario no encontrado' }), {
        status: 404,
        headers: JSON_HEADERS
      });
    }

    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 6) {
      return new Response(JSON.stringify({ error: 'La contraseña debe tener al menos 6 caracteres' }), {
        status: 400,
        headers: JSON_HEADERS
      });
    }

    const passwordHash = bcrypt.hashSync(newPassword, 10);
    await executeD1(env, 'UPDATE profiles SET password_hash = ? WHERE id = ?', [passwordHash, targetId]);

    return new Response(JSON.stringify({ success: true, message: 'Contraseña actualizada correctamente' }), {
      headers: JSON_HEADERS
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error?.message || 'Error al actualizar contraseña' }), {
      status: 500,
      headers: JSON_HEADERS
    });
  }
};
