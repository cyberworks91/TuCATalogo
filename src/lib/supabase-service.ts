import { useAuthStore } from '../store';
import { invalidateCachedCatalogProducts } from './catalog-cache';

export const DEFAULT_PRODUCT_TYPES = [
  { id: 'f383fc82-cc48-4132-95dc-d2afaf7a644e', name: 'Comida', emoji: '🥩' },
  { id: '2de98033-da9f-4b1b-a706-afcab9068a99', name: 'Aseo', emoji: '🧼' },
  { id: 'de4fbc88-f26d-4140-aef7-68d21fa28c2a', name: 'Juguetes', emoji: '🧸' },
  { id: 'd60b7e9c-1e4f-4439-8861-6064419b91fc', name: 'Artículos Escolares', emoji: '🎒' },
  { id: '54de9592-ee4f-41a6-896c-d335d9570251', name: 'Misceláneas', emoji: '👕' },
  { id: '0aa26adb-7bd0-4c50-8c74-bc6c34f43da0', name: 'Electrónicos', emoji: '📱' },
  { id: 'a98c87bb-b149-430a-a27a-590fe7a10d56', name: 'Ferretería', emoji: '🛠️' },
  { id: 'c6349869-2758-4efa-9701-05f36115e36a', name: 'Otros', emoji: '📦' }
];


const getLocalOrders = (catalogId?: string) => {
  try {
    const raw = localStorage.getItem('app_local_orders');
    const list = raw ? JSON.parse(raw) : [];
    if (catalogId) {
      return list.filter((o: any) => o.catalog_id === catalogId);
    }
    return list;
  } catch (e) {
    return [];
  }
};

const saveLocalOrder = (order: any) => {
  try {
    const raw = localStorage.getItem('app_local_orders');
    const list = raw ? JSON.parse(raw) : [];
    const dedupedMap = new Map<string, any>();
    if (order?.id) dedupedMap.set(order.id, order);
    (Array.isArray(list) ? list : []).forEach((o: any) => {
      if (!o?.id) return;
      if (o.id === order?.id) {
        dedupedMap.set(o.id, { ...o, ...order });
      } else if (!dedupedMap.has(o.id)) {
        dedupedMap.set(o.id, o);
      }
    });
    localStorage.setItem('app_local_orders', JSON.stringify(Array.from(dedupedMap.values())));
  } catch (e) {
    console.warn('Failed to save local order:', e);
  }
};

const deleteLocalOrder = (id: string) => {
  try {
    const raw = localStorage.getItem('app_local_orders');
    const list = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((o: any) => o.id !== id);
    localStorage.setItem('app_local_orders', JSON.stringify(filtered));
  } catch (e) {
    console.warn('Failed to delete local order:', e);
  }
};

// --- Orders Caching & Priority Helpers ---
const ordersMemoryCache = new Map<string, { data: any[]; timestamp: number }>();

export const getOrdersPriorityTier = (status?: string): number => {
  if (status === 'pending') return 1; // 1: Solicitados (máxima prioridad de atención y carga)
  if (status === 'processing' || status === 'ready') return 2; // 2: Tramitados / Listos
  return 3; // 3: Otros (entregados, completados, archivados)
};

export const sortOrdersByPriority = (list: any[]): any[] => {
  if (!Array.isArray(list)) return [];
  const uniqueMap = new Map<string, any>();
  for (const item of list) {
    if (!item) continue;
    const key = item.id ? String(item.id) : '';
    if (key) {
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, item);
      }
    } else {
      uniqueMap.set(`__anon_${uniqueMap.size}`, item);
    }
  }
  return Array.from(uniqueMap.values()).sort((a, b) => {
    const pA = getOrdersPriorityTier(a?.status);
    const pB = getOrdersPriorityTier(b?.status);
    if (pA !== pB) return pA - pB;
    const tA = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b?.created_at ? new Date(b.created_at).getTime() : 0;
    return tB - tA; // Más recientes primero dentro de su grupo
  });
};

const getOrderCacheKey = (catalogId?: string) => `app_orders_cache_${catalogId || 'all'}`;

export const getCachedOrdersSync = (catalogId?: string): any[] => {
  const cacheKey = getOrderCacheKey(catalogId);
  const mem = ordersMemoryCache.get(cacheKey);
  if (mem && Array.isArray(mem.data)) {
    return mem.data;
  }
  // Leer cache persistente de localStorage específico del catálogo
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sorted = sortOrdersByPriority(parsed);
        ordersMemoryCache.set(cacheKey, { data: sorted, timestamp: Date.now() });
        return sorted;
      }
    }
  } catch {}

  // Fallback a app_local_orders
  const fallback = sortOrdersByPriority(getLocalOrders(catalogId));
  if (fallback.length > 0) {
    ordersMemoryCache.set(cacheKey, { data: fallback, timestamp: Date.now() });
  }
  return fallback;
};

export const saveOrdersToCache = (catalogId: string | undefined, orders: any[]) => {
  if (!Array.isArray(orders)) return;
  const sorted = sortOrdersByPriority(orders);
  const cacheKey = getOrderCacheKey(catalogId);
  ordersMemoryCache.set(cacheKey, { data: sorted, timestamp: Date.now() });
  try {
    localStorage.setItem(cacheKey, JSON.stringify(sorted));
  } catch (e) {
    console.warn('Failed to save orders to localStorage cache:', e);
  }

  // Sincronizar en app_local_orders
  try {
    const raw = localStorage.getItem('app_local_orders');
    let localList: any[] = raw ? JSON.parse(raw) : [];
    const localMap = new Map<string, any>(localList.map(o => [o.id, o]));
    sorted.forEach(o => localMap.set(o.id, o));
    localStorage.setItem('app_local_orders', JSON.stringify(Array.from(localMap.values())));
  } catch {}
};

export const updateOrderInCache = (order: any) => {
  if (!order || !order.id) return;
  saveLocalOrder(order);

  const keysToUpdate = ['all'];
  if (order.catalog_id) keysToUpdate.push(order.catalog_id);

  keysToUpdate.forEach(key => {
    const cacheKey = `app_orders_cache_${key}`;
    const mem = ordersMemoryCache.get(cacheKey);
    let list: any[] = mem ? [...mem.data] : [];
    if (list.length === 0) {
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) list = JSON.parse(raw);
      } catch {}
    }

    const mergedMap = new Map<string, any>();
    list.forEach((o: any) => {
      if (o?.id) mergedMap.set(o.id, o);
    });
    const prev = mergedMap.get(order.id);
    mergedMap.set(order.id, prev ? { ...prev, ...order } : order);
    const sorted = sortOrdersByPriority(Array.from(mergedMap.values()));
    ordersMemoryCache.set(cacheKey, { data: sorted, timestamp: Date.now() });
    try {
      localStorage.setItem(cacheKey, JSON.stringify(sorted));
    } catch {}
  });
};

export const removeOrderFromCache = (id: string) => {
  deleteLocalOrder(id);
  ordersMemoryCache.forEach((entry, key) => {
    entry.data = entry.data.filter(o => o.id !== id);
    try {
      localStorage.setItem(`app_orders_cache_${key}`, JSON.stringify(entry.data));
    } catch {}
  });
};

export const processRawOrders = (rows: any[], localList?: any[]): any[] => {
  if (!rows || !Array.isArray(rows)) return [];
  if (!localList) {
    try {
      const raw = localStorage.getItem('app_local_orders');
      if (raw) localList = JSON.parse(raw);
    } catch {}
    if (!localList) localList = [];
  }

  const localMap = new Map<string, any>();
  localList.forEach(o => localMap.set(o.id, o));

  const parsed = rows.map((r: any) => {
    let parsedItems = r.items;
    if (typeof r.items === 'string') {
      try { parsedItems = JSON.parse(r.items); } catch (e) { parsedItems = r.items; }
    }
    let parsedClientInfo = r.client_info;
    if (typeof r.client_info === 'string') {
      try { parsedClientInfo = JSON.parse(r.client_info); } catch (e) { parsedClientInfo = r.client_info; }
    }
    const localMatch = localMap.get(r.id);
    return {
      ...r,
      items: parsedItems,
      client_info: parsedClientInfo || localMatch?.client_info,
      order_number: r.order_number || localMatch?.order_number || null,
      order_index: r.order_index ?? localMatch?.order_index ?? null,
      deal_type: r.deal_type || localMatch?.deal_type || 'Factura de Mercancía'
    };
  });

  const chronological = [...parsed].sort((a, b) => {
    const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tA - tB;
  });

  let maxIndex = 0;
  chronological.forEach(o => {
    let idx = Number(o.order_index) || 0;
    if (!idx && o.order_number) {
      const digits = String(o.order_number).replace(/\D/g, '');
      if (digits.length >= 8) idx = Number(digits.slice(2));
      else if (digits.length > 0) idx = Number(digits);
    }
    if (idx > maxIndex) maxIndex = idx;
  });

  chronological.forEach(o => {
    let idx = Number(o.order_index) || 0;
    if (!idx) {
      maxIndex += 1;
      idx = maxIndex;
      o.order_index = idx;
    } else {
      o.order_index = idx;
    }

    if (!o.order_number) {
      const dateObj = o.created_at ? new Date(o.created_at) : new Date();
      const yearStr = dateObj.getFullYear().toString().slice(-2);
      o.order_number = `${yearStr}${String(idx).padStart(6, '0')}`;
    }
  });

  const valid = parsed.filter((o: any) => o.status !== 'deleted' && o.status !== 'canceled');
  return sortOrdersByPriority(valid);
};

let usersMemoryCache: { data: any[]; timestamp: number } | null = null;
const USERS_CACHE_TTL = 60 * 1000; // 60 seconds memory cache
const USERS_CACHE_KEY = 'app_cached_users_list';

export const getCachedUsersSync = (catalogId?: string): any[] => {
  const dedupeUsers = (arr: any[]) => {
    const map = new Map<string, any>();
    (arr || []).forEach(u => {
      if (u?.id) map.set(u.id, u);
    });
    return Array.from(map.values());
  };

  if (usersMemoryCache && usersMemoryCache.data) {
    const list = dedupeUsers(usersMemoryCache.data);
    return catalogId ? list.filter((u: any) => u.catalog_id === catalogId || !u.catalog_id) : list;
  }
  try {
    const raw = localStorage.getItem(USERS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const list = dedupeUsers(parsed);
        return catalogId ? list.filter((u: any) => u.catalog_id === catalogId || !u.catalog_id) : list;
      }
    }
  } catch {}
  return getLocalProfiles(catalogId);
};

export const clearUsersMemoryCache = () => {
  usersMemoryCache = null;
  try {
    localStorage.removeItem(USERS_CACHE_KEY);
  } catch {}
};

const getLocalProfiles = (catalogId?: string) => {
  try {
    const raw = localStorage.getItem('app_local_profiles');
    const parsed = raw ? JSON.parse(raw) : [];
    const map = new Map<string, any>();
    (Array.isArray(parsed) ? parsed : []).forEach((p: any) => {
      if (p?.id) map.set(p.id, p);
    });
    const list = Array.from(map.values());
    if (catalogId) {
      return list.filter((p: any) => p.catalog_id === catalogId || !p.catalog_id);
    }
    return list;
  } catch (e) {
    return [];
  }
};

const stripPasswordHash = (u: any) => {
  if (!u || typeof u !== 'object') return u;
  const { password_hash, ...safe } = u;
  return safe;
};

const saveLocalProfile = (profile: any) => {
  const safeProfile = stripPasswordHash(profile);
  try {
    const raw = localStorage.getItem('app_local_profiles');
    const list = raw ? JSON.parse(raw) : [];
    const existsIdx = list.findIndex((p: any) => p.id === safeProfile.id);
    if (existsIdx >= 0) {
      list[existsIdx] = stripPasswordHash({ ...list[existsIdx], ...safeProfile });
    } else {
      list.push(safeProfile);
    }
    localStorage.setItem('app_local_profiles', JSON.stringify(list));

    // Update memory cache
    if (usersMemoryCache && usersMemoryCache.data) {
      const idx = usersMemoryCache.data.findIndex((u: any) => u.id === safeProfile.id);
      if (idx >= 0) {
        usersMemoryCache.data[idx] = stripPasswordHash({ ...usersMemoryCache.data[idx], ...safeProfile });
      } else {
        usersMemoryCache.data.unshift(safeProfile);
      }
    }
    // Update local storage users cache
    try {
      const cachedRaw = localStorage.getItem(USERS_CACHE_KEY);
      if (cachedRaw) {
        const cachedList = JSON.parse(cachedRaw);
        const idx = cachedList.findIndex((u: any) => u.id === safeProfile.id);
        if (idx >= 0) cachedList[idx] = stripPasswordHash({ ...cachedList[idx], ...safeProfile });
        else cachedList.unshift(safeProfile);
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(cachedList));
      }
    } catch {}

    return safeProfile;
  } catch (e) {
    console.warn('Failed to save local profile:', e);
    return safeProfile;
  }
};

const deleteLocalProfile = (id: string) => {
  try {
    const raw = localStorage.getItem('app_local_profiles');
    const list = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((p: any) => p.id !== id);
    localStorage.setItem('app_local_profiles', JSON.stringify(filtered));

    if (usersMemoryCache && usersMemoryCache.data) {
      usersMemoryCache.data = usersMemoryCache.data.filter((u: any) => u.id !== id);
    }
    try {
      const cachedRaw = localStorage.getItem(USERS_CACHE_KEY);
      if (cachedRaw) {
        const cachedList = JSON.parse(cachedRaw);
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(cachedList.filter((u: any) => u.id !== id)));
      }
    } catch {}
  } catch (e) {
    console.warn('Failed to delete local profile:', e);
  }
};

export const storageService = {
  async uploadFile(bucket: string, file: File | Blob, path: string): Promise<string> {
    const fileObj = file instanceof File ? file : new File([file], path.split('/').pop() || 'image.jpg', { type: file.type || 'image/jpeg' });

    // 1. Upload to ImageKit via backend endpoint
    const folderName = `/tucatalogo/${bucket || 'general'}`;
    const cleanFileName = fileObj.name ? fileObj.name.replace(/[^a-zA-Z0-9._-]/g, '_') : `file_${Date.now()}.jpg`;

    try {
      const formData = new FormData();
      formData.append('file', fileObj);
      formData.append('fileName', cleanFileName);
      formData.append('folder', folderName);

      const res = await fetch('/api/imagekit/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (data && data.url) {
        console.log(`Successfully uploaded to ImageKit folder '${folderName}':`, data.url);
        return data.url;
      } else {
        console.warn('ImageKit server response had no url:', data);
      }
    } catch (err: any) {
      console.warn('ImageKit backend upload failed, trying direct client auth:', err);
    }

    // 2. Direct ImageKit upload attempt using /api/imagekit/auth
    try {
      const authRes = await fetch('/api/imagekit/auth');
      const authData = await authRes.json();
      if (authData && authData.signature && authData.token) {
        const directForm = new FormData();
        directForm.append('file', fileObj);
        directForm.append('fileName', cleanFileName);
        directForm.append('publicKey', authData.publicKey);
        directForm.append('signature', authData.signature);
        directForm.append('expire', String(authData.expire));
        directForm.append('token', authData.token);
        directForm.append('folder', folderName);

        const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
          method: 'POST',
          body: directForm
        });
        const uploadData = await uploadRes.json();
        if (uploadData && uploadData.url) {
          console.log('Successfully uploaded to ImageKit directly:', uploadData.url);
          return uploadData.url;
        }
      }
    } catch (directErr) {
      console.warn('Direct ImageKit upload also failed:', directErr);
    }

    // 3. Fallback to compressed Data URL only if upload completely fails (so DB does not get bloated with multi-MB base64)
    console.warn('ImageKit upload failed, generating lightweight compressed Data URL fallback');
    return new Promise((resolve) => {
      try {
        const img = new Image();
        const objectUrl = URL.createObjectURL(fileObj);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          const canvas = document.createElement('canvas');
          const maxDim = 800;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.65));
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string) || '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(fileObj);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string) || '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(fileObj);
        };
        img.src = objectUrl;
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(fileObj);
      }
    });
  },

  async deleteFile(bucket: string, path: string) {
    // Cloudinary or local image deletion no-op for now
    console.log(`Deleting file ${path} from ${bucket}`);
  }
};

export const authService = {
  async register(email: string, password: string, metadata: any) {
    try {
      const token = useAuthStore.getState().session?.access_token;
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          id: metadata.id,
          email,
          password,
          username: metadata.username,
          full_name: metadata.full_name,
          phone: metadata.phone,
          role: metadata.role,
          catalog_id: metadata.catalog_id,
          created_by: metadata.created_by || null
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          const safeUser = saveLocalProfile(data.user);
          return {
            user: { id: safeUser.id, email: safeUser.email, user_metadata: safeUser },
            session: { user: safeUser, access_token: data.access_token }
          };
        }
      } else if (res.status !== 404) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Error al registrar usuario');
      }

      // Fallback when server endpoint is unavailable
      const id = (metadata.id && String(metadata.id).trim()) 
        ? String(metadata.id).trim() 
        : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'usr_' + Date.now() + '_' + Math.floor(Math.random()*100000));
      const profile = {
        id,
        email,
        username: metadata.username || email.split('@')[0],
        full_name: metadata.full_name || metadata.username || email.split('@')[0],
        phone: metadata.phone || '',
        role: metadata.role || 'user',
        catalog_id: metadata.catalog_id,
        created_by: metadata.created_by || null
      };
      await dbService.updateProfile(id, profile);
      return { user: { id, email, user_metadata: metadata } };
    } catch (error) {
      console.warn('Register notice:', error);
      throw error;
    }
  },

  async createClientUser(email?: string, password = '123456', metadata: any = {}) {
    try {
      const targetEmail = email && email.trim() !== '' 
        ? email.trim() 
        : `cliente_${Date.now()}_${Math.floor(Math.random()*10000)}@catalogo.local`;
      const userId = (metadata.id && String(metadata.id).trim())
        ? String(metadata.id).trim()
        : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'cli_' + Date.now() + '_' + Math.floor(Math.random()*100000));

      const profilePayload = {
        id: userId,
        email: targetEmail,
        username: metadata.username || metadata.full_name?.toLowerCase().replace(/\s+/g, '_') || `cliente_${Date.now()}`,
        full_name: metadata.full_name,
        phone: metadata.phone || '',
        province: metadata.province || '',
        municipality: metadata.municipality || '',
        address_detail: metadata.address_detail || '',
        client_type: metadata.client_type || 'persona',
        company_name: metadata.company_name || '',
        nit: metadata.nit || '',
        ci_number: metadata.ci_number || '',
        gestor: metadata.gestor || '',
        role: metadata.role || 'client',
        catalog_id: metadata.catalog_id,
        created_by: metadata.created_by || null
      };

      const profile = await dbService.updateProfile(userId, profilePayload);
      return profile || profilePayload;
    } catch (error) {
      console.warn('createClientUser notice:', error);
      return null;
    }
  },

  async login(identifier: string, password: string) {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          const safeUser = saveLocalProfile(data.user);
          return {
            user: { id: safeUser.id, email: safeUser.email, user_metadata: safeUser },
            session: { user: safeUser, access_token: data.access_token }
          };
        }
      }

      if (res.status === 400 || res.status === 401) {
        return null;
      }

      // Fallback only when /api/auth/login is unavailable (e.g. 404)
      const d1Res = await queryD1('SELECT * FROM profiles WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?) LIMIT 1', [identifier, identifier]);
      if (d1Res && d1Res.length > 0) {
        const user = stripPasswordHash(d1Res[0]);
        return { user: { id: user.id, email: user.email, user_metadata: user }, session: { user } };
      }
      const localProfiles = getLocalProfiles();
      const match = localProfiles.find((p: any) => p.email === identifier || p.username === identifier);
      if (match) {
        const safeMatch = stripPasswordHash(match);
        return { user: { id: safeMatch.id, email: safeMatch.email, user_metadata: safeMatch }, session: { user: safeMatch } };
      }
      return null;
    } catch (error) {
      console.warn('Notice in login:', error);
      return null;
    }
  },

  async logout() {
    return Promise.resolve();
  },

  async getProfile(id: string) {
    try {
      const d1Res = await queryD1('SELECT * FROM profiles WHERE id = ? LIMIT 1', [id]);
      if (d1Res && d1Res.length > 0) return stripPasswordHash(d1Res[0]);
      const localProfiles = getLocalProfiles();
      return stripPasswordHash(localProfiles.find((p: any) => p.id === id) || null);
    } catch (error) {
      console.warn('Notice in getProfile D1:', error);
      return null;
    }
  },
  
  async updateUser(updates: { email?: string; password?: string; data?: any }) {
    if (updates?.password) {
      const authState = useAuthStore.getState();
      const token = authState.session?.access_token;
      const res = await fetch('/api/auth/update-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          newPassword: updates.password,
          userId: authState.user?.id
        })
      });
      if (!res.ok && res.status !== 404) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Error al actualizar la contraseña');
      }
    }
    return updates;
  },

  async adminUpdatePassword(userId: string, newPassword: string) {
    const authState = useAuthStore.getState();
    const token = authState.session?.access_token;
    const res = await fetch('/api/admin/update-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        userId,
        newPassword,
        requesterId: authState.user?.id
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'No se pudo actualizar la contraseña');
    }
    return data;
  }
};

const normalizeProduct = (p: any) => {
  if (!p) return p;
  let unitsPerBox = p.units_per_box;
  let cleanDesc = p.description || '';
  if ((unitsPerBox === undefined || unitsPerBox === null) && cleanDesc) {
    const match = cleanDesc.match(/\[box:(\d+)\]/i);
    if (match) {
      unitsPerBox = parseInt(match[1]);
    }
  }
  let invoiceName = p.invoice_name;
  if (!invoiceName && cleanDesc) {
    const matchInv = cleanDesc.match(/\[invoice_name:(.*?)\]/i);
    if (matchInv) {
      invoiceName = matchInv[1];
    }
  }
  let extraCodes: { code: string; invoice_name: string }[] = [];
  if (Array.isArray(p.extra_codes)) {
    extraCodes = p.extra_codes;
  } else if (typeof p.extra_codes === 'string' && p.extra_codes.trim()) {
    try { extraCodes = JSON.parse(p.extra_codes); } catch { extraCodes = []; }
  } else if (cleanDesc) {
    const matchExtra = cleanDesc.match(/\[extra_codes:([^\]]+)\]/i);
    if (matchExtra && matchExtra[1]) {
      try {
        extraCodes = JSON.parse(decodeURIComponent(matchExtra[1]));
      } catch {
        try { extraCodes = JSON.parse(matchExtra[1]); } catch { extraCodes = []; }
      }
    }
  }
  const normalizedExtraCodes = Array.isArray(extraCodes)
    ? extraCodes
        .map((ec: any) => ({
          code: String(ec?.code || '').trim(),
          invoice_name: String(ec?.invoice_name || '').trim()
        }))
        .filter((ec) => ec.code.length > 0 || ec.invoice_name.length > 0)
    : [];
  if (cleanDesc) {
    cleanDesc = cleanDesc
      .replace(/\[box:\d+\]/gi, '')
      .replace(/\[invoice_name:.*?\]/gi, '')
      .replace(/\[extra_codes:[^\]]*\]/gi, '')
      .trim();
  }

  const refPrice = Number(p.ref_price ?? p.price_ref ?? 0);
  const cupPrice = Number(p.cup_price ?? p.price ?? 0);
  const minQty = Number(p.min_wholesale_qty ?? p.min_quantity ?? 1);

  return {
    ...p,
    name: p.name ? String(p.name) : '',
    description: cleanDesc || '',
    ref_price: refPrice,
    cup_price: cupPrice,
    price_ref: refPrice,
    price: cupPrice,
    min_wholesale_qty: minQty,
    min_quantity: minQty,
    sale_price: p.sale_price !== null && p.sale_price !== undefined ? Number(p.sale_price) : undefined,
    sale_wholesale_price_ref: p.sale_wholesale_price_ref !== null && p.sale_wholesale_price_ref !== undefined ? Number(p.sale_wholesale_price_ref) : undefined,
    custom_wholesale_price_mn: p.custom_wholesale_price_mn !== null && p.custom_wholesale_price_mn !== undefined ? Number(p.custom_wholesale_price_mn) : undefined,
    units_per_box: unitsPerBox ? Number(unitsPerBox) : undefined,
    invoice_name: invoiceName || p.invoice_name || undefined,
    extra_codes: normalizedExtraCodes.length > 0 ? normalizedExtraCodes : undefined,
    photos: (() => {
      let rawPhotos: any[] = [];
      if (typeof p.photos === 'string') {
        try {
          rawPhotos = JSON.parse(p.photos);
        } catch {
          rawPhotos = [p.photos];
        }
      } else if (Array.isArray(p.photos)) {
        rawPhotos = p.photos;
      }
      return rawPhotos
        .filter((url: any) => typeof url === 'string')
        .map((url: string) => url.trim())
        .filter((url: string) => url.length > 0 && url !== '\\r' && url !== '\r' && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:image/') || url.startsWith('/')));
    })()
  };
};

const productsClientCache = new Map<string, { products: any[]; timestamp: number }>();

export function clearProductsClientCache(catalogId?: string) {
  if (catalogId) {
    productsClientCache.delete(catalogId);
    invalidateCachedCatalogProducts(catalogId);
  } else {
    productsClientCache.clear();
    invalidateCachedCatalogProducts();
  }
}

function computeCatalogSyncSignature(prodCount: number, rawSig: string | null | undefined): string {
  if (!rawSig) return `${prodCount}:empty`;
  const tokens = String(rawSig).split('~').sort();
  let h1 = 2166136261;
  let h2 = 2166136261;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    for (let j = 0; j < t.length; j++) {
      const ch = t.charCodeAt(j);
      h1 ^= ch;
      h1 = Math.imul(h1, 16777619);
      h2 ^= ch + j;
      h2 = Math.imul(h2, 16777619);
    }
    h1 ^= 126;
    h1 = Math.imul(h1, 16777619);
  }
  return `${prodCount}:${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

async function queryD1(sql: string, params: any[] = [], retries = 1, fresh = false) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('/api/d1/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fresh ? { sql, params, fresh: true } : { sql, params })
      });
      if (res.ok) {
        const json = await res.json();
        if (json && json.result && json.result[0] && json.result[0].results) {
          return json.result[0].results;
        }
      }
    } catch (err) {
      if (attempt === retries) return null;
      await new Promise(r => setTimeout(r, 400));
    }
  }
  return null;
}

async function syncProductToD1(prod: any) {
  if (!prod || !prod.id) return;
  const refPrice = Number(prod.ref_price ?? prod.price_ref ?? 0);
  const cupPrice = Number(prod.cup_price ?? prod.price ?? 0);
  const minQty = Number(prod.min_wholesale_qty ?? prod.min_quantity ?? 1);
  let photosStr = JSON.stringify(prod.photos || []);

  await queryD1(
    `INSERT OR REPLACE INTO products (
      id, catalog_id, type_id, code, name, invoice_name, description,
      price, price_ref, ref_price, cup_price,
      classification, sale_price, sale_wholesale_price_ref, custom_wholesale_price_mn,
      is_active, units_per_box, min_quantity, min_wholesale_qty,
      out_of_stock_since, out_of_stock_at, photos, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      prod.id, prod.catalog_id, prod.type_id || null, prod.code || null, prod.name, prod.invoice_name || null,
      prod.description || null, cupPrice, refPrice, refPrice, cupPrice,
      prod.classification || 'stock', prod.sale_price ?? null, prod.sale_wholesale_price_ref ?? null, prod.custom_wholesale_price_mn ?? null,
      prod.is_active ? 1 : 0, prod.units_per_box || 1, minQty, minQty,
      prod.out_of_stock_at || prod.out_of_stock_since || null, prod.out_of_stock_at || prod.out_of_stock_since || null,
      photosStr, prod.created_at || new Date().toISOString()
    ]
  );
}

let catalogsMemoryCache: { data: any[]; timestamp: number } | null = null;
const CATALOGS_MEMORY_CACHE_TTL = 30 * 1000;

export function clearCatalogsMemoryCache(slugOrId?: string) {
  catalogsMemoryCache = null;
  try {
    if (slugOrId) {
      localStorage.removeItem(`app_catalog_cache_${slugOrId.toLowerCase()}`);
    } else {
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('app_catalog_cache_') || key === 'app_cached_catalogs') {
          localStorage.removeItem(key);
        }
      });
    }
  } catch {}
}

export const dbService = {
  // Catalogs
  async getCatalogs(forceRefresh = false) {
    if (!forceRefresh && catalogsMemoryCache && (Date.now() - catalogsMemoryCache.timestamp < CATALOGS_MEMORY_CACHE_TTL)) {
      return catalogsMemoryCache.data;
    }
    try {
      let d1Res = await queryD1(`
        SELECT c.*, 
          (SELECT COUNT(*) FROM products p WHERE p.catalog_id = c.id AND (p.is_active = 1 OR p.is_active IS NULL)) as published_products_count
        FROM catalogs c
      `);
      if (!d1Res) {
        d1Res = await queryD1('SELECT * FROM catalogs');
      }
      if (d1Res) {
        const mapped = d1Res.map((c: any) => {
          const parsedSettings = typeof c.settings === 'string' ? JSON.parse(c.settings) : (c.settings || {});
          return {
            ...c,
            exchange_rate: Number(c.exchange_rate) || 1,
            published_products_count: c.published_products_count !== undefined && c.published_products_count !== null 
              ? Number(c.published_products_count) 
              : undefined,
            settings: parsedSettings,
            is_deleted: Boolean(c.is_deleted || parsedSettings.is_deleted),
            deleted_at: c.deleted_at || parsedSettings.deleted_at || null,
            deletion_reason: c.deletion_reason || parsedSettings.deletion_reason || null,
            deleted_by: c.deleted_by || parsedSettings.deleted_by || null
          };
        });
        catalogsMemoryCache = { data: mapped, timestamp: Date.now() };
        return mapped;
      }
      return [];
    } catch (error) {
      console.warn('Notice in getCatalogs:', error);
      return [];
    }
  },
  // Lightweight preview photos query (only reads first 6 photos, not entire product catalog)
  async getCatalogPreviewPhotos(catalogId: string, limit = 6): Promise<string[]> {
    if (!catalogId) return [];
    try {
      const d1Res = await queryD1(
        `SELECT photos FROM products WHERE catalog_id = ? AND (is_active = 1 OR is_active IS NULL) AND photos IS NOT NULL AND photos != '[]' LIMIT ?`,
        [catalogId, limit]
      );
      if (d1Res && Array.isArray(d1Res)) {
        const photos: string[] = [];
        for (const row of d1Res) {
          let list: string[] = [];
          if (Array.isArray(row.photos)) list = row.photos;
          else if (typeof row.photos === 'string') {
            try { list = JSON.parse(row.photos); } catch { list = [row.photos]; }
          }
          if (list && list[0] && typeof list[0] === 'string' && list[0].trim()) {
            photos.push(list[0].trim());
          }
        }
        return photos;
      }
      return [];
    } catch (error) {
      console.warn('Notice in getCatalogPreviewPhotos:', error);
      return [];
    }
  },
  async getCatalogBySlug(slug: string, options?: { fresh?: boolean }) {
    try {
      if (!slug) return null;
      const fresh = options?.fresh === true;
      let d1Res = await queryD1(`
        SELECT c.*, 
          (SELECT COUNT(*) FROM products p WHERE p.catalog_id = c.id AND (p.is_active = 1 OR p.is_active IS NULL)) as published_products_count
        FROM catalogs c WHERE slug = ? LIMIT 1
      `, [slug], 1, fresh);
      if (!d1Res || d1Res.length === 0) {
        d1Res = await queryD1('SELECT * FROM catalogs WHERE slug = ? LIMIT 1', [slug], 1, fresh);
      }
      if (d1Res && d1Res.length > 0) {
        const cat = d1Res[0];
        const parsedSettings = typeof cat.settings === 'string' ? JSON.parse(cat.settings) : (cat.settings || {});
        return {
          ...cat,
          exchange_rate: Number(cat.exchange_rate) || 1,
          published_products_count: cat.published_products_count !== undefined && cat.published_products_count !== null 
            ? Number(cat.published_products_count) 
            : undefined,
          settings: parsedSettings,
          is_deleted: Boolean(cat.is_deleted || parsedSettings.is_deleted),
          deleted_at: cat.deleted_at || parsedSettings.deleted_at || null,
          deletion_reason: cat.deletion_reason || parsedSettings.deletion_reason || null,
          deleted_by: cat.deleted_by || parsedSettings.deleted_by || null
        };
      }
      return null;
    } catch (error) {
      console.warn('Notice in getCatalogBySlug:', error);
      return null;
    }
  },
  async getCatalogSyncSnapshot(slugOrId: string, fresh = true): Promise<{ catalog: any; signature: string | null } | null> {
    try {
      if (!slugOrId) return null;
      const d1Res = await queryD1(
        `
          SELECT c.*,
            (SELECT COUNT(*) FROM products p WHERE p.catalog_id = c.id) AS prod_count,
            (SELECT COUNT(*) FROM products p WHERE p.catalog_id = c.id AND (p.is_active = 1 OR p.is_active IS NULL)) AS published_products_count,
            (SELECT GROUP_CONCAT(
              SUBSTR(p.id, 1, 8) || '|' ||
              COALESCE(p.classification, '') || '|' ||
              COALESCE(SUBSTR(p.type_id, 1, 8), '') || '|' ||
              COALESCE(p.is_active, 1) || '|' ||
              COALESCE(p.ref_price, 0) || '|' ||
              COALESCE(p.cup_price, 0) || '|' ||
              COALESCE(p.sale_price, 0) || '|' ||
              COALESCE(p.sale_wholesale_price_ref, 0) || '|' ||
              COALESCE(p.custom_wholesale_price_mn, 0) || '|' ||
              COALESCE(p.min_wholesale_qty, 1) || '|' ||
              COALESCE(p.units_per_box, 1) || '|' ||
              REPLACE(COALESCE(p.code, ''), '~', '') || '|' ||
              REPLACE(COALESCE(p.name, ''), '~', '') || '|' ||
              LENGTH(COALESCE(p.description, '')) || '|' ||
              LENGTH(COALESCE(p.photos, '')) || '|' ||
              COALESCE(SUBSTR(p.photos, 1, 48), '')
            , '~') FROM products p WHERE p.catalog_id = c.id) AS prod_sig
          FROM catalogs c
          WHERE c.slug = ? OR LOWER(c.slug) = LOWER(?) OR c.id = ?
          LIMIT 1
        `,
        [slugOrId, slugOrId, slugOrId],
        1,
        fresh
      );

      if (d1Res && d1Res.length > 0) {
        const row = d1Res[0];
        const parsedSettings = typeof row.settings === 'string' ? JSON.parse(row.settings) : (row.settings || {});
        const prodCount = Number(row.prod_count || 0);
        const signature = computeCatalogSyncSignature(prodCount, row.prod_sig);
        const { prod_count: _pc, prod_sig: _ps, ...catFields } = row;
        return {
          catalog: {
            ...catFields,
            exchange_rate: Number(catFields.exchange_rate) || 1,
            published_products_count: catFields.published_products_count !== undefined && catFields.published_products_count !== null
              ? Number(catFields.published_products_count)
              : undefined,
            settings: parsedSettings,
            is_deleted: Boolean(catFields.is_deleted || parsedSettings.is_deleted),
            deleted_at: catFields.deleted_at || parsedSettings.deleted_at || null,
            deletion_reason: catFields.deletion_reason || parsedSettings.deletion_reason || null,
            deleted_by: catFields.deleted_by || parsedSettings.deleted_by || null
          },
          signature
        };
      }

      // Fallback if lightweight query returned nothing or failed
      const fallbackCat = await dbService.getCatalogBySlug(slugOrId, { fresh });
      if (fallbackCat) {
        return { catalog: fallbackCat, signature: null };
      }
      return null;
    } catch (error) {
      console.warn('Notice in getCatalogSyncSnapshot:', error);
      const fallbackCat = await dbService.getCatalogBySlug(slugOrId, { fresh }).catch(() => null);
      return fallbackCat ? { catalog: fallbackCat, signature: null } : null;
    }
  },
  async createCatalog(catalog: any) {
    try {
      clearCatalogsMemoryCache();
      const catId = catalog.id || crypto.randomUUID();
      const settingsStr = typeof catalog.settings === 'object' ? JSON.stringify(catalog.settings) : (catalog.settings || '{}');
      const createdAt = catalog.created_at || new Date().toISOString();

      await queryD1(
        'INSERT OR REPLACE INTO catalogs (id, name, slug, exchange_rate, settings, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [catId, catalog.name, catalog.slug, Number(catalog.exchange_rate) || 1, settingsStr, createdAt]
      );

      return {
        ...catalog,
        id: catId,
        exchange_rate: Number(catalog.exchange_rate) || 1,
        settings: typeof catalog.settings === 'string' ? JSON.parse(catalog.settings) : (catalog.settings || {}),
        created_at: createdAt
      };
    } catch (error) {
      console.warn('Notice in createCatalog:', error);
      return catalog;
    }
  },
  async updateCatalog(id: string, updates: any) {
    try {
      clearCatalogsMemoryCache();
      const setClauses: string[] = [];
      const params: any[] = [];
      if (updates.exchange_rate !== undefined) {
        setClauses.push('exchange_rate = ?');
        params.push(Number(updates.exchange_rate) || 0);
      }
      if (updates.name !== undefined) {
        setClauses.push('name = ?');
        params.push(updates.name);
      }
      if (updates.slug !== undefined) {
        setClauses.push('slug = ?');
        params.push(updates.slug);
      }
      if (updates.settings !== undefined) {
        setClauses.push('settings = ?');
        params.push(typeof updates.settings === 'object' ? JSON.stringify(updates.settings) : updates.settings);
      }
      if (setClauses.length > 0) {
        params.push(id);
        await queryD1(`UPDATE catalogs SET ${setClauses.join(', ')} WHERE id = ?`, params);
      }

      const d1Res = await queryD1('SELECT * FROM catalogs WHERE id = ? LIMIT 1', [id]);
      if (d1Res && d1Res.length > 0) {
        const cat = d1Res[0];
        const parsedSettings = typeof cat.settings === 'string' ? JSON.parse(cat.settings) : (cat.settings || {});
        return {
          ...cat,
          exchange_rate: Number(cat.exchange_rate || 1),
          settings: parsedSettings,
          is_deleted: Boolean(cat.is_deleted || parsedSettings.is_deleted),
          deleted_at: cat.deleted_at || parsedSettings.deleted_at || null,
          deletion_reason: cat.deletion_reason || parsedSettings.deletion_reason || null,
          deleted_by: cat.deleted_by || parsedSettings.deleted_by || null
        };
      }
      return { id, ...updates };
    } catch (error) {
      console.warn('Notice in updateCatalog:', error);
      return { id, ...updates };
    }
  },
  async deleteCatalog(id: string) {
    try {
      clearCatalogsMemoryCache();
      if (!id) return false;
      await queryD1('DELETE FROM products WHERE catalog_id = ?', [id]).catch(() => {});
      await queryD1('DELETE FROM product_types WHERE catalog_id = ?', [id]).catch(() => {});
      await queryD1('DELETE FROM orders WHERE catalog_id = ?', [id]).catch(() => {});
      await queryD1('DELETE FROM catalogs WHERE id = ?', [id]);
      return true;
    } catch (error) {
      console.warn('Notice in deleteCatalog:', error);
      return false;
    }
  },

  // Products
  async getProducts(catalogId: string, options?: { fresh?: boolean }) {
    try {
      if (!catalogId) return [];
      const fresh = options?.fresh === true;
      const d1Res = await queryD1('SELECT * FROM products WHERE catalog_id = ?', [catalogId], 1, fresh);
      if (d1Res) {
        const mapped = d1Res.map((p: any) => {
          let photos: string[] = [];
          if (typeof p.photos === 'string') {
            try { photos = JSON.parse(p.photos); } catch { photos = [p.photos]; }
          } else if (Array.isArray(p.photos)) {
            photos = p.photos;
          }
          return normalizeProduct({ ...p, photos, is_active: Boolean(p.is_active) });
        });
        productsClientCache.set(catalogId, { products: mapped, timestamp: Date.now() });
        return mapped;
      }
      // If network temporarily failed (d1Res is null), return cached products if available
      const cached = productsClientCache.get(catalogId);
      if (cached && cached.products && cached.products.length > 0) {
        return cached.products;
      }
      return [];
    } catch (error) {
      console.warn('Notice in getProducts:', error);
      const cached = productsClientCache.get(catalogId);
      if (cached && cached.products && cached.products.length > 0) {
        return cached.products;
      }
      return [];
    }
  },
  async searchAllProducts(query: string) {
    try {
      const cleanQuery = (query || '').trim();
      if (!cleanQuery) return [];
      const likeTerm = `%${cleanQuery}%`;
      const d1Res = await queryD1(
        "SELECT p.*, c.id as catalog_row_id, c.name as catalog_name, c.slug as catalog_slug, c.settings as catalog_settings FROM products p INNER JOIN catalogs c ON p.catalog_id = c.id WHERE p.is_active = 1 AND (p.name LIKE ? OR COALESCE(p.code, '') LIKE ?) LIMIT 40",
        [likeTerm, likeTerm]
      );
      if (d1Res) {
        return d1Res
          .filter((p: any) => {
            if (!p.catalog_slug && !p.catalog_id) return false;
            if (p.catalog_settings) {
              try {
                const parsedSettings = typeof p.catalog_settings === 'string'
                  ? JSON.parse(p.catalog_settings)
                  : p.catalog_settings;
                if (parsedSettings?.is_deleted) return false;
              } catch {}
            }
            return true;
          })
          .map((p: any) => {
            let photos: string[] = [];
            if (typeof p.photos === 'string') {
              try { photos = JSON.parse(p.photos); } catch { photos = [p.photos]; }
            } else if (Array.isArray(p.photos)) {
              photos = p.photos;
            }
            return {
              ...normalizeProduct({ ...p, photos, is_active: Boolean(p.is_active) }),
              catalogs: {
                id: p.catalog_row_id || p.catalog_id,
                name: p.catalog_name || 'Catálogo',
                slug: p.catalog_slug || p.catalog_id
              }
            };
          });
      }
      return [];
    } catch (error) {
      console.warn('Notice in searchAllProducts:', error);
      return [];
    }
  },
  async createProduct(product: any) {
    try {
      const cleanProduct = { ...product };
      if (!cleanProduct.id) {
        cleanProduct.id = crypto.randomUUID();
      }
      if (cleanProduct.units_per_box && cleanProduct.units_per_box > 0) {
        let desc = cleanProduct.description || '';
        desc = desc.replace(/\[box:\d+\]/gi, '').trim();
        cleanProduct.description = desc ? `${desc}\n[box:${cleanProduct.units_per_box}]` : `[box:${cleanProduct.units_per_box}]`;
      }
      if (cleanProduct.invoice_name) {
        let desc = cleanProduct.description || '';
        desc = desc.replace(/\[invoice_name:.*?\]/gi, '').trim();
        cleanProduct.description = desc ? `${desc}\n[invoice_name:${cleanProduct.invoice_name}]` : `[invoice_name:${cleanProduct.invoice_name}]`;
      }
      if (Array.isArray(cleanProduct.extra_codes)) {
        const cleanedExtra = cleanProduct.extra_codes
          .map((ec: any) => ({
            code: String(ec?.code || '').trim(),
            invoice_name: String(ec?.invoice_name || '').trim()
          }))
          .filter((ec: any) => ec.code.length > 0 || ec.invoice_name.length > 0);
        let desc = (cleanProduct.description || '').replace(/\[extra_codes:[^\]]*\]/gi, '').trim();
        if (cleanedExtra.length > 0) {
          const encodedTag = `[extra_codes:${encodeURIComponent(JSON.stringify(cleanedExtra))}]`;
          cleanProduct.description = desc ? `${desc}\n${encodedTag}` : encodedTag;
        } else {
          cleanProduct.description = desc;
        }
      }

      const resProd = normalizeProduct(cleanProduct);
      await syncProductToD1({ ...resProd, description: cleanProduct.description });
      clearProductsClientCache(cleanProduct.catalog_id);
      return resProd;
    } catch (error) {
      console.warn('Unhandled exception in createProduct:', error);
      return normalizeProduct(product);
    }
  },
  async updateProduct(id: string, updates: any) {
    try {
      clearProductsClientCache(updates.catalog_id);
      const cleanUpdates = { ...updates };
      if (cleanUpdates.units_per_box && cleanUpdates.units_per_box > 0) {
        let desc = cleanUpdates.description || '';
        desc = desc.replace(/\[box:\d+\]/gi, '').trim();
        cleanUpdates.description = desc ? `${desc}\n[box:${cleanUpdates.units_per_box}]` : `[box:${cleanUpdates.units_per_box}]`;
      } else if (cleanUpdates.units_per_box === null || cleanUpdates.units_per_box === 0) {
        if (cleanUpdates.description) {
          cleanUpdates.description = cleanUpdates.description.replace(/\[box:\d+\]/gi, '').trim();
        }
      }
      if (cleanUpdates.invoice_name) {
        let desc = cleanUpdates.description || '';
        desc = desc.replace(/\[invoice_name:.*?\]/gi, '').trim();
        cleanUpdates.description = desc ? `${desc}\n[invoice_name:${cleanUpdates.invoice_name}]` : `[invoice_name:${cleanUpdates.invoice_name}]`;
      } else if (cleanUpdates.invoice_name === '' || cleanUpdates.invoice_name === null) {
        if (cleanUpdates.description) {
          cleanUpdates.description = cleanUpdates.description.replace(/\[invoice_name:.*?\]/gi, '').trim();
        }
      }
      if (cleanUpdates.extra_codes !== undefined && cleanUpdates.description !== undefined) {
        const cleanedExtra = Array.isArray(cleanUpdates.extra_codes)
          ? cleanUpdates.extra_codes
              .map((ec: any) => ({
                code: String(ec?.code || '').trim(),
                invoice_name: String(ec?.invoice_name || '').trim()
              }))
              .filter((ec: any) => ec.code.length > 0 || ec.invoice_name.length > 0)
          : [];
        let desc = (cleanUpdates.description || '').replace(/\[extra_codes:[^\]]*\]/gi, '').trim();
        if (cleanedExtra.length > 0) {
          const encodedTag = `[extra_codes:${encodeURIComponent(JSON.stringify(cleanedExtra))}]`;
          cleanUpdates.description = desc ? `${desc}\n${encodedTag}` : encodedTag;
        } else {
          cleanUpdates.description = desc;
        }
      }

      const fieldMap: Record<string, string> = {
        catalog_id: 'catalog_id',
        type_id: 'type_id',
        code: 'code',
        name: 'name',
        invoice_name: 'invoice_name',
        description: 'description',
        price: 'price',
        price_ref: 'price_ref',
        ref_price: 'ref_price',
        cup_price: 'cup_price',
        classification: 'classification',
        sale_price: 'sale_price',
        sale_wholesale_price_ref: 'sale_wholesale_price_ref',
        custom_wholesale_price_mn: 'custom_wholesale_price_mn',
        is_active: 'is_active',
        units_per_box: 'units_per_box',
        min_quantity: 'min_quantity',
        min_wholesale_qty: 'min_wholesale_qty',
        out_of_stock_since: 'out_of_stock_since',
        out_of_stock_at: 'out_of_stock_at',
        photos: 'photos'
      };

      const setClauses: string[] = [];
      const params: any[] = [];

      for (const [key, colName] of Object.entries(fieldMap)) {
        if (cleanUpdates[key] !== undefined) {
          setClauses.push(`${colName} = ?`);
          let val = cleanUpdates[key];
          if (key === 'photos' && Array.isArray(val)) {
            val = JSON.stringify(val);
          } else if (key === 'is_active') {
            val = val ? 1 : 0;
          } else if (val === undefined) {
            val = null;
          }
          params.push(val);
        }
      }

      if (setClauses.length > 0) {
        params.push(id);
        await queryD1(`UPDATE products SET ${setClauses.join(', ')} WHERE id = ?`, params);
      }

      const d1Res = await queryD1('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
      if (d1Res && d1Res.length > 0) {
        const p = d1Res[0];
        if (!updates.catalog_id && p.catalog_id) {
          clearProductsClientCache(p.catalog_id);
        }
        let photos: string[] = [];
        if (typeof p.photos === 'string') {
          try { photos = JSON.parse(p.photos); } catch { photos = [p.photos]; }
        } else if (Array.isArray(p.photos)) {
          photos = p.photos;
        }
        return normalizeProduct({ ...p, photos, is_active: Boolean(p.is_active) });
      }

      return normalizeProduct({ ...cleanUpdates, id });
    } catch (error) {
      console.warn('Unhandled exception in updateProduct:', error);
      return normalizeProduct({ ...updates, id });
    }
  },
  async deleteProduct(id: string) {
    try {
      clearProductsClientCache();
      await queryD1('DELETE FROM products WHERE id = ?', [id]);
    } catch (error) {
      console.warn('Error deleting product from D1:', error);
    }
  },

  // Product Types
  async getProductTypes() {
    try {
      let d1Res: any[] = [];
      try {
        d1Res = await queryD1('SELECT * FROM product_types');
      } catch (err) {
        try {
          await queryD1('ALTER TABLE product_types ADD COLUMN emoji TEXT;');
          d1Res = await queryD1('SELECT * FROM product_types');
        } catch (e) {}
      }
      if (!d1Res || d1Res.length === 0) {
        const local = localStorage.getItem('app_product_types');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          } catch {}
        }
        return DEFAULT_PRODUCT_TYPES;
      }
      const types = (d1Res || []).map((pt: any) => ({
        ...pt,
        emoji: pt.emoji || '📦'
      }));
      try {
        localStorage.setItem('app_product_types', JSON.stringify(types));
      } catch {}
      return types;
    } catch (error) {
      console.warn('Notice in getProductTypes:', error);
      return DEFAULT_PRODUCT_TYPES;
    }
  },
  async createProductType(type: any) {
    try {
      const id = type.id || crypto.randomUUID();
      const emoji = type.emoji || '📦';
      try {
        await queryD1('INSERT OR REPLACE INTO product_types (id, name, emoji) VALUES (?, ?, ?)', [id, type.name, emoji]);
      } catch (err) {
        try {
          await queryD1('ALTER TABLE product_types ADD COLUMN emoji TEXT;');
          await queryD1('INSERT OR REPLACE INTO product_types (id, name, emoji) VALUES (?, ?, ?)', [id, type.name, emoji]);
        } catch (err2) {
          await queryD1('INSERT OR REPLACE INTO product_types (id, name) VALUES (?, ?)', [id, type.name]);
        }
      }
      return { id, name: type.name, emoji };
    } catch (error) {
      console.warn('Notice in createProductType:', error);
      return type;
    }
  },
  async updateProductType(id: string, updates: any) {
    try {
      const emoji = updates.emoji !== undefined ? updates.emoji : '📦';
      if (updates.name !== undefined || updates.emoji !== undefined) {
        try {
          await queryD1('UPDATE product_types SET name = ?, emoji = ? WHERE id = ?', [updates.name, emoji, id]);
        } catch (err) {
          try {
            await queryD1('ALTER TABLE product_types ADD COLUMN emoji TEXT;');
            await queryD1('UPDATE product_types SET name = ?, emoji = ? WHERE id = ?', [updates.name, emoji, id]);
          } catch (err2) {
            await queryD1('UPDATE product_types SET name = ? WHERE id = ?', [updates.name, id]);
          }
        }
      }
      return { id, ...updates, emoji };
    } catch (error) {
      console.warn('Notice in updateProductType:', error);
      return { id, ...updates };
    }
  },
  async deleteProductType(id: string) {
    try {
      await queryD1('DELETE FROM product_types WHERE id = ?', [id]);
    } catch (error) {
      console.warn('Notice in deleteProductType:', error);
    }
  },

  // Profiles / Users
  getCachedUsers(catalogId?: string) {
    return getCachedUsersSync(catalogId);
  },

  async getPurchasingUserIds(catalogId?: string): Promise<string[]> {
    if (!catalogId) return [];
    try {
      const d1Res = await queryD1('SELECT DISTINCT user_id FROM orders WHERE catalog_id = ? AND user_id IS NOT NULL', [catalogId]);
      if (d1Res && Array.isArray(d1Res)) {
        return d1Res.map((r: any) => r.user_id).filter(Boolean);
      }
    } catch (e) {
      console.warn('Error fetching purchasing user IDs:', e);
    }
    return [];
  },

  async getUsers(catalogId?: string, forceRefresh = false) {
    // 1. Instant return if memory cache is valid
    if (!forceRefresh && usersMemoryCache && (Date.now() - usersMemoryCache.timestamp < USERS_CACHE_TTL)) {
      const list = usersMemoryCache.data;
      return catalogId ? list.filter((u: any) => u.catalog_id === catalogId || !u.catalog_id) : list;
    }

    let remoteUsers: any[] = [];
    try {
      let sql = 'SELECT * FROM profiles';
      const params: any[] = [];
      if (catalogId) {
        sql += ' WHERE catalog_id = ? OR catalog_id IS NULL OR catalog_id = ""';
        params.push(catalogId);
      }
      const d1Res = await queryD1(sql, params);
      if (d1Res) remoteUsers = d1Res;
    } catch (error) {
      console.warn('Error fetching users from D1:', error);
    }

    const localUsers = getLocalProfiles(catalogId);
    const combinedMap = new Map();
    remoteUsers.forEach(u => combinedMap.set(u.id, stripPasswordHash(u)));
    localUsers.forEach(u => {
      const safeLocal = stripPasswordHash(u);
      if (combinedMap.has(safeLocal.id)) {
        const remote = combinedMap.get(safeLocal.id);
        combinedMap.set(safeLocal.id, { ...remote, ...safeLocal });
      } else {
        combinedMap.set(safeLocal.id, safeLocal);
      }
    });

    const result = Array.from(combinedMap.values());

    // Update memory & local storage cache
    if (!catalogId) {
      usersMemoryCache = { data: result, timestamp: Date.now() };
      try {
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(result));
      } catch {}
    } else {
      if (!usersMemoryCache) {
        usersMemoryCache = { data: result, timestamp: Date.now() };
      } else {
        const existingMap = new Map();
        usersMemoryCache.data.forEach(u => existingMap.set(u.id, u));
        result.forEach(u => existingMap.set(u.id, u));
        usersMemoryCache = { data: Array.from(existingMap.values()), timestamp: Date.now() };
      }
      try {
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(usersMemoryCache.data));
      } catch {}
    }

    return result;
  },
  async updateProfile(id: string, updates: any) {
    let existing: any = null;
    try {
      const d1Res = await queryD1('SELECT * FROM profiles WHERE id = ? LIMIT 1', [id]);
      if (d1Res && d1Res.length > 0) existing = d1Res[0];
    } catch (e) {}

    if (!existing) {
      const localProfiles = getLocalProfiles();
      existing = localProfiles.find((p: any) => p.id === id) || {};
    }

    const payload = { ...existing, id, ...updates };
    if (payload.catalog_id === '') payload.catalog_id = null;

    saveLocalProfile(payload);

    try {
      try {
        await queryD1(
          `INSERT OR REPLACE INTO profiles (
            id, catalog_id, username, full_name, role, phone, password_hash, ci_number, nit, province, municipality, address_detail, email, company_name, avatar_url, is_active, created_at, created_by, gestor
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            payload.catalog_id || null,
            payload.username || null,
            payload.full_name || null,
            payload.role || 'user',
            payload.phone || null,
            payload.password_hash || null,
            payload.ci_number || null,
            payload.nit || null,
            payload.province || null,
            payload.municipality || null,
            payload.address_detail || null,
            payload.email || null,
            payload.company_name || null,
            payload.avatar_url || null,
            payload.is_active ? 1 : 0,
            payload.created_at || new Date().toISOString(),
            payload.created_by || null,
            payload.gestor || null
          ]
        );
      } catch (d1Error) {
        try {
          await queryD1('ALTER TABLE profiles ADD COLUMN gestor TEXT;');
          await queryD1(
            `INSERT OR REPLACE INTO profiles (
              id, catalog_id, username, full_name, role, phone, password_hash, ci_number, nit, province, municipality, address_detail, email, company_name, avatar_url, is_active, created_at, created_by, gestor
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              payload.catalog_id || null,
              payload.username || null,
              payload.full_name || null,
              payload.role || 'user',
              payload.phone || null,
              payload.password_hash || null,
              payload.ci_number || null,
              payload.nit || null,
              payload.province || null,
              payload.municipality || null,
              payload.address_detail || null,
              payload.email || null,
              payload.company_name || null,
              payload.avatar_url || null,
              payload.is_active ? 1 : 0,
              payload.created_at || new Date().toISOString(),
              payload.created_by || null,
              payload.gestor || null
            ]
          );
        } catch (d1FallbackErr) {
          try {
            await queryD1(
              `INSERT OR REPLACE INTO profiles (
                id, catalog_id, username, full_name, role, phone, password_hash, ci_number, nit, province, municipality, address_detail, email, company_name, avatar_url, is_active, created_at, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                id,
                payload.catalog_id || null,
                payload.username || null,
                payload.full_name || null,
                payload.role || 'user',
                payload.phone || null,
                payload.password_hash || null,
                payload.ci_number || null,
                payload.nit || null,
                payload.province || null,
                payload.municipality || null,
                payload.address_detail || null,
                payload.email || null,
                payload.company_name || null,
                payload.avatar_url || null,
                payload.is_active ? 1 : 0,
                payload.created_at || new Date().toISOString(),
                payload.created_by || null
              ]
            );
          } catch (finalSqlErr) {
            console.warn('Notice in updateProfile D1 query:', finalSqlErr);
          }
        }
      }

      try {
        const rawActive = localStorage.getItem('app_active_user') || sessionStorage.getItem('app_active_user');
        if (rawActive) {
          const active = JSON.parse(rawActive);
          if (active && active.id === id) {
            const updatedActive = stripPasswordHash({ ...active, ...payload });
            if (localStorage.getItem('app_active_user')) {
              localStorage.setItem('app_active_user', JSON.stringify(updatedActive));
            }
            if (sessionStorage.getItem('app_active_user')) {
              sessionStorage.setItem('app_active_user', JSON.stringify(updatedActive));
            }
            useAuthStore.getState().setUser(updatedActive);
          }
        }
      } catch (e) {
        console.warn('Error updating active user store:', e);
      }

      return stripPasswordHash(payload);
    } catch (error) {
      console.warn('updateProfile error:', error);
      return stripPasswordHash(payload);
    }
  },
  async deleteUser(id: string) {
    deleteLocalProfile(id);
    try {
      await queryD1('DELETE FROM profiles WHERE id = ?', [id]);
    } catch (error) {
      console.warn('Error in deleteUser D1:', error);
    }
  },

  // Orders
  getCachedOrders(catalogId?: string) {
    return getCachedOrdersSync(catalogId);
  },

  sortOrdersByPriority(orders: any[]) {
    return sortOrdersByPriority(orders);
  },

  async getOrders(catalogId?: string, userId?: string) {
    try {
      let sql = 'SELECT * FROM orders';
      const conditions: string[] = [];
      const params: any[] = [];
      if (catalogId) {
        conditions.push('catalog_id = ?');
        params.push(catalogId);
      }
      if (userId) {
        conditions.push('user_id = ?');
        params.push(userId);
      }
      if (conditions.length > 0) {
        sql += ' WHERE ' + conditions.join(' AND ');
      }
      // Prioridad a nivel de consulta: Solicitados -> Tramitados -> Otros, y más recientes primero
      sql += ` ORDER BY CASE WHEN status = 'pending' THEN 1 WHEN status IN ('processing', 'ready') THEN 2 ELSE 3 END, created_at DESC`;

      const d1Res = await queryD1(sql, params);
      if (d1Res) {
        const processed = processRawOrders(d1Res);
        // Guardar en cache local persistente
        saveOrdersToCache(catalogId, processed);
        return processed;
      }
    } catch (error) {
      console.warn('Error fetching remote orders from D1:', error);
    }

    const localOrders = getCachedOrdersSync(catalogId).filter(o => !userId || o.user_id === userId);
    return localOrders;
  },

  // Carga priorizada en 3 fases: Solicitados -> Tramitados -> Otros (con actualización en segundo plano)
  async getOrdersPrioritized(
    catalogId?: string,
    onStageUpdate?: (orders: any[], stage: 'cached' | 'pending' | 'processing' | 'complete') => void
  ): Promise<any[]> {
    // 0. Devolver inmediatamente lo que haya en cache local sin esperar la red
    let currentList = getCachedOrdersSync(catalogId);
    if (onStageUpdate && currentList.length > 0) {
      onStageUpdate(currentList, 'cached');
    }

    try {
      // Fase 1: Cargar Solicitados (status = 'pending') con máxima prioridad
      let pendingSql = "SELECT * FROM orders WHERE status = 'pending'";
      const pendingParams: any[] = [];
      if (catalogId) {
        pendingSql += " AND catalog_id = ?";
        pendingParams.push(catalogId);
      }
      pendingSql += " ORDER BY created_at DESC";

      const pendingRows = await queryD1(pendingSql, pendingParams);
      let freshPending: any[] = [];
      if (pendingRows) {
        freshPending = processRawOrders(pendingRows);
        const freshPendingIds = new Set(freshPending.map(o => o.id));
        const existingNonPending = currentList.filter(o => o.status !== 'pending' && !freshPendingIds.has(o.id));
        currentList = sortOrdersByPriority([...freshPending, ...existingNonPending]);
        if (onStageUpdate) {
          onStageUpdate(currentList, 'pending');
        }
      }

      // Fase 2: Cargar Tramitados y Listos (status IN ('processing', 'ready')) con segunda prioridad
      let processingSql = "SELECT * FROM orders WHERE status IN ('processing', 'ready')";
      const processingParams: any[] = [];
      if (catalogId) {
        processingSql += " AND catalog_id = ?";
        processingParams.push(catalogId);
      }
      processingSql += " ORDER BY created_at DESC";

      const processingRows = await queryD1(processingSql, processingParams);
      let freshProcessing: any[] = [];
      if (processingRows) {
        freshProcessing = processRawOrders(processingRows);
        const freshProcessingIds = new Set(freshProcessing.map(o => o.id));
        const pendingSlice = currentList.filter(o => o.status === 'pending' && !freshProcessingIds.has(o.id));
        const pendingSliceIds = new Set(pendingSlice.map(o => o.id));
        const existingOthers = currentList.filter(
          o => o.status !== 'pending' && o.status !== 'processing' && o.status !== 'ready' && !freshProcessingIds.has(o.id) && !pendingSliceIds.has(o.id)
        );
        currentList = sortOrdersByPriority([...freshProcessing, ...pendingSlice, ...existingOthers]);
        if (onStageUpdate) {
          onStageUpdate(currentList, 'processing');
        }
      }

      // Fase 3: Cargar Otros (entregados, cancelados, etc.) y consolidación total
      let othersSql = "SELECT * FROM orders WHERE status NOT IN ('pending', 'processing', 'ready') AND status NOT IN ('deleted', 'canceled')";
      const othersParams: any[] = [];
      if (catalogId) {
        othersSql += " AND catalog_id = ?";
        othersParams.push(catalogId);
      }
      othersSql += " ORDER BY created_at DESC";

      const othersRows = await queryD1(othersSql, othersParams);
      if (othersRows) {
        const freshOthers = processRawOrders(othersRows);
        const freshOthersIds = new Set(freshOthers.map(o => o.id));
        const pendingSlice = currentList.filter(o => o.status === 'pending' && !freshOthersIds.has(o.id));
        const processingSlice = currentList.filter(o => (o.status === 'processing' || o.status === 'ready') && !freshOthersIds.has(o.id));
        currentList = sortOrdersByPriority([...pendingSlice, ...processingSlice, ...freshOthers]);
      }

      // Guardar lista completa sincronizada en cache local
      saveOrdersToCache(catalogId, currentList);
      if (onStageUpdate) {
        onStageUpdate(currentList, 'complete');
      }

      return currentList;
    } catch (error) {
      console.warn('Error in getOrdersPrioritized:', error);
      const fallback = getCachedOrdersSync(catalogId);
      if (onStageUpdate) onStageUpdate(fallback, 'complete');
      return fallback;
    }
  },

  subscribeToOrders(callback: () => void) {
    // Polling interval for D1 order updates
    const interval = setInterval(() => {
      callback();
    }, 15000);
    return () => clearInterval(interval);
  },

  async createOrder(order: any) {
    const orderWithId = {
      id: order.id || crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...order
    };

    updateOrderInCache(orderWithId);

    try {
      const itemsJson = typeof orderWithId.items === 'string' ? orderWithId.items : JSON.stringify(orderWithId.items || []);
      const clientInfoJson = typeof orderWithId.client_info === 'string' ? orderWithId.client_info : JSON.stringify(orderWithId.client_info || {});

      await queryD1(
        `INSERT OR REPLACE INTO orders (id, catalog_id, user_id, order_number, order_index, deal_type, payment_method, status, exchange_rate, items, client_info, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderWithId.id, orderWithId.catalog_id || null, orderWithId.user_id || null, orderWithId.order_number || null, orderWithId.order_index || 0,
          orderWithId.deal_type || null, orderWithId.payment_method || null, orderWithId.status || 'pending',
          orderWithId.exchange_rate || 1, itemsJson, clientInfoJson, orderWithId.created_at
        ]
      );
    } catch (err) {
      console.warn('D1 createOrder insert warning:', err);
    }

    return orderWithId;
  },
  async updateOrder(id: string, updates: any) {
    updateOrderInCache({ id, ...updates });
    try {
      const setClauses: string[] = [];
      const params: any[] = [];

      const fieldMap: Record<string, string> = {
        catalog_id: 'catalog_id',
        user_id: 'user_id',
        order_number: 'order_number',
        order_index: 'order_index',
        deal_type: 'deal_type',
        payment_method: 'payment_method',
        status: 'status',
        exchange_rate: 'exchange_rate',
        items: 'items',
        client_info: 'client_info'
      };

      for (const [key, colName] of Object.entries(fieldMap)) {
        if (updates[key] !== undefined) {
          setClauses.push(`${colName} = ?`);
          let val = updates[key];
          if ((key === 'items' || key === 'client_info') && typeof val === 'object') {
            val = JSON.stringify(val);
          }
          params.push(val);
        }
      }

      if (setClauses.length > 0) {
        params.push(id);
        await queryD1(`UPDATE orders SET ${setClauses.join(', ')} WHERE id = ?`, params);
      }
    } catch (error) {
      console.warn('Error in updateOrder D1:', error);
    }
    return { id, ...updates };
  },
  async deleteOrder(id: string) {
    removeOrderFromCache(id);
    try {
      await queryD1('DELETE FROM orders WHERE id = ?', [id]);
    } catch (error) {
      console.warn('Error deleting order from D1:', error);
    }
  },

  // Global Settings
  async getClients(catalogId?: string) {
    return this.getUsers(catalogId);
  },

  async getGlobalSettings() {
    try {
      const d1Res = await queryD1('SELECT * FROM global_settings LIMIT 1');
      if (d1Res && d1Res.length > 0) {
        const gs = d1Res[0];
        const parsedSettings = typeof gs.settings === 'string' ? JSON.parse(gs.settings) : (gs.settings || {});
        
        const defaultFooter = {
          about: '',
          schedule: '',
          email: '',
          phone: '',
          whatsapp: '',
          address: '',
          map_url: ''
        };

        const footer = typeof parsedSettings.footer === 'object' && parsedSettings.footer
          ? { ...defaultFooter, ...parsedSettings.footer }
          : (typeof gs.footer === 'object' && gs.footer ? { ...defaultFooter, ...gs.footer } : defaultFooter);

        return {
          id: gs.id || 'global',
          logo: parsedSettings.logo ?? gs.logo ?? null,
          top_bar_color: parsedSettings.top_bar_color || gs.top_bar_color || '#ffffff',
          top_bar_text_color: parsedSettings.top_bar_text_color || gs.top_bar_text_color || '#000000',
          top_bar_font: parsedSettings.top_bar_font || gs.top_bar_font || 'Inter',
          bottom_bar_color: parsedSettings.bottom_bar_color || gs.bottom_bar_color || '#ffffff',
          bottom_bar_text_color: parsedSettings.bottom_bar_text_color || gs.bottom_bar_text_color || '#000000',
          bottom_bar_font: parsedSettings.bottom_bar_font || gs.bottom_bar_font || 'Inter',
          bg_color: parsedSettings.bg_color || gs.bg_color || '#f9fafb',
          font_family: parsedSettings.font_family || gs.font_family || 'Inter',
          ...parsedSettings,
          footer
        };
      }
      return null;
    } catch (error) {
      console.warn('Notice in getGlobalSettings D1:', error);
      return null;
    }
  },
  async updateGlobalSettings(updates: any) {
    try {
      const id = updates.id || 'global';
      let settingsPayload: any = {};

      if (updates.settings && typeof updates.settings === 'object') {
        settingsPayload = { ...updates.settings };
      } else {
        settingsPayload = { ...updates };
        delete settingsPayload.id;
        delete settingsPayload.updated_at;
      }

      const settingsObj = JSON.stringify(settingsPayload);
      const updatedAt = new Date().toISOString();

      await queryD1(
        'INSERT OR REPLACE INTO global_settings (id, settings, updated_at) VALUES (?, ?, ?)',
        [id, settingsObj, updatedAt]
      );

      return { id, ...settingsPayload, updated_at: updatedAt };
    } catch (error) {
      console.warn('Notice in updateGlobalSettings D1:', error);
      return updates;
    }
  }
};
