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

const b64urlEncode = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const b64urlDecode = (input: string): Uint8Array => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const signJwt = async (payload: Record<string, any>, secret: string): Promise<string | null> => {
  if (!secret) return null;
  const enc = new TextEncoder();
  const headerB64 = b64urlEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const bodyB64 = b64urlEncode(enc.encode(JSON.stringify({ ...payload, exp })));
  const data = enc.encode(`${headerB64}.${bodyB64}`);
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return `${headerB64}.${bodyB64}.${b64urlEncode(new Uint8Array(sig))}`;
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
    const { id: requestedId, email, password, username, full_name, phone, role, catalog_id, created_by } = body || {};
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !cleanPassword) {
      return new Response(JSON.stringify({ error: 'Correo y contraseña requeridos' }), {
        status: 400,
        headers: JSON_HEADERS
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return new Response(JSON.stringify({ error: 'Correo electrónico inválido' }), {
        status: 400,
        headers: JSON_HEADERS
      });
    }

    const existing = await executeD1(env, 'SELECT id FROM profiles WHERE LOWER(email) = LOWER(?) LIMIT 1', [cleanEmail]);
    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ error: 'Ya existe un usuario con ese correo electrónico' }), {
        status: 409,
        headers: JSON_HEADERS
      });
    }

    let userId = (requestedId && String(requestedId).trim()) ? String(requestedId).trim() : crypto.randomUUID();
    if (requestedId && String(requestedId).trim()) {
      const existingById = await executeD1(env, 'SELECT id FROM profiles WHERE id = ? LIMIT 1', [userId]);
      if (existingById && existingById.length > 0) {
        return new Response(JSON.stringify({ error: 'Ya existe un usuario con ese identificador' }), {
          status: 409,
          headers: JSON_HEADERS
        });
      }
    }

    const secret = env.SESSION_SECRET || '';
    const caller = await verifyToken(request.headers.get('authorization'), secret);
    let callerRole = caller?.role;
    if (caller?.id) {
      const callerRows = await executeD1(env, 'SELECT role, email FROM profiles WHERE id = ? LIMIT 1', [caller.id]);
      if (callerRows[0]) {
        callerRole = callerRows[0].email?.toLowerCase() === 'frandyj91@gmail.com' ? 'superadmin' : callerRows[0].role;
      }
    }

    const requestedRole = typeof role === 'string' ? role.trim().toLowerCase() : 'user';
    let finalRole = 'user';
    if (cleanEmail.toLowerCase() === 'frandyj91@gmail.com') {
      finalRole = 'superadmin';
    } else if (requestedRole === 'superadmin') {
      finalRole = callerRole === 'superadmin' ? 'superadmin' : 'user';
    } else if (['admin', 'editor', 'client', 'user'].includes(requestedRole)) {
      finalRole = requestedRole;
    }

    const passwordHash = bcrypt.hashSync(cleanPassword, 10);
    const cleanUsername = (typeof username === 'string' && username.trim()) ? username.trim() : cleanEmail.split('@')[0];
    const cleanFullName = (typeof full_name === 'string' && full_name.trim()) ? full_name.trim() : cleanUsername;
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanCatalogId = (typeof catalog_id === 'string' && catalog_id.trim()) ? catalog_id.trim() : null;
    const cleanCreatedBy = (typeof created_by === 'string' && created_by.trim()) ? created_by.trim() : null;
    const nowIso = new Date().toISOString();

    try {
      await executeD1(
        env,
        `INSERT INTO profiles (
          id, catalog_id, username, full_name, role, phone, password_hash, email, is_active, created_at, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          cleanCatalogId,
          cleanUsername,
          cleanFullName,
          finalRole,
          cleanPhone,
          passwordHash,
          cleanEmail,
          1,
          nowIso,
          cleanCreatedBy
        ]
      );
    } catch (insertErr: any) {
      const msg = String(insertErr?.message || '');
      if (/no\s+column\s+named\s+created_by/i.test(msg)) {
        await executeD1(
          env,
          `INSERT INTO profiles (
            id, catalog_id, username, full_name, role, phone, password_hash, email, is_active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            cleanCatalogId,
            cleanUsername,
            cleanFullName,
            finalRole,
            cleanPhone,
            passwordHash,
            cleanEmail,
            1,
            nowIso
          ]
        );
      } else {
        throw insertErr;
      }
    }

    const newProfile = {
      id: userId,
      catalog_id: cleanCatalogId,
      username: cleanUsername,
      full_name: cleanFullName,
      role: finalRole,
      phone: cleanPhone,
      email: cleanEmail,
      is_active: 1,
      created_at: nowIso,
      created_by: cleanCreatedBy
    };

    const accessToken = await signJwt({ id: userId, email: cleanEmail, role: finalRole }, secret);

    return new Response(JSON.stringify({ user: newProfile, access_token: accessToken }), {
      headers: JSON_HEADERS
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error?.message || 'Error al registrar usuario' }), {
      status: 500,
      headers: JSON_HEADERS
    });
  }
};
