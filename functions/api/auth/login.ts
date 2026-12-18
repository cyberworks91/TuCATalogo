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

const timingSafeEqual = (a: string, b: string): boolean => {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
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
    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!identifier || !password) {
      return new Response(JSON.stringify({ error: 'Usuario y contraseña requeridos' }), {
        status: 400,
        headers: JSON_HEADERS
      });
    }

    const rows = await executeD1(
      env,
      'SELECT * FROM profiles WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?) LIMIT 1',
      [identifier, identifier]
    );
    if (!rows || rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Usuario o contraseña incorrectos' }), {
        status: 401,
        headers: JSON_HEADERS
      });
    }

    const user = rows[0];
    if (user.password_hash && String(user.password_hash).trim() !== '') {
      const storedHash = String(user.password_hash);
      let isValid = false;
      if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
        isValid = bcrypt.compareSync(password, storedHash);
      } else {
        isValid = timingSafeEqual(password, storedHash);
      }
      if (!isValid) {
        return new Response(JSON.stringify({ error: 'Usuario o contraseña incorrectos' }), {
          status: 401,
          headers: JSON_HEADERS
        });
      }
    }

    const { password_hash: _ph, ...safeUser } = user;
    const accessToken = await signJwt(
      { id: user.id, email: user.email, role: user.role },
      env.SESSION_SECRET || ''
    );

    return new Response(JSON.stringify({ user: safeUser, access_token: accessToken }), {
      headers: JSON_HEADERS
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error?.message || 'Error al iniciar sesión' }), {
      status: 500,
      headers: JSON_HEADERS
    });
  }
};
