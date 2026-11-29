export class ApiError extends Error {
  status?: number;
  data?: Record<string, unknown> | null;

  constructor(message: string, status?: number, data?: Record<string, unknown> | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export async function api<T = unknown>(
  path: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  data?: unknown,
  options?: {suppressAuthEvent?: boolean; signal?: AbortSignal},
): Promise<T> {
  const headers: Record<string, string> = {'X-Requested-With': 'delivery'};
  const init: RequestInit = {
    method,
    headers,
    credentials: 'same-origin',
    signal: options?.signal,
  };
  if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(data);
  }
  let res: Response;
  try {
    res = await fetch('/api' + path, init);
  } catch (err) {
    if (isAbortError(err) || options?.signal?.aborted) {
      throw err;
    }
    throw new ApiError('网络连接异常，请稍后重试');
  }
  let raw: string;
  try {
    raw = await res.text();
  } catch (err) {
    if (isAbortError(err) || options?.signal?.aborted) {
      throw err;
    }
    throw new ApiError('响应中断，请刷新查询结果', res.status);
  }
  let value: unknown = null;
  if (raw) {
    try {
      value = JSON.parse(raw);
    } catch {
      throw new ApiError('响应中断，请刷新查询结果', res.status);
    }
  }
  if (!res.ok) {
    if (res.status === 401 && !options?.suppressAuthEvent && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const obj = (value && typeof value === 'object' ? value : null) as Record<string, unknown> | null;
    const msg = typeof obj?.message === 'string' && obj.message ? obj.message : '请求失败';
    throw new ApiError(msg, res.status, obj);
  }
  return value as T;
}

export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v !== null && v !== undefined) {
      search.set(k, String(v));
    }
  }
  return search.toString();
}
