import dns from 'dns/promises';
import net from 'net';

export interface PingResult {
  ok: boolean;
  status: 'online' | 'unreachable';
  statusCode: number | null;
  latencyMs: number | null;
  checkedAt: string;
  error?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    if (normalized.startsWith('ff')) return true; // multicast
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }

  return true;
}

export function validateExternalHttpsUrl(rawUrl: string): { valid: boolean; parsed?: URL; reason?: string } {
  if (typeof rawUrl !== 'string') {
    return { valid: false, reason: 'URL must be a string.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return { valid: false, reason: 'URL must be between 1 and 500 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTPS URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credentials in URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, reason: 'Private or internal hostnames are blocked.' };
  }

  // Literal IP check (strip IPv6 brackets)
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (net.isIP(bareHost) !== 0 && isPrivateOrReservedIp(bareHost)) {
    return { valid: false, reason: 'Private or loopback IP addresses are blocked.' };
  }

  return { valid: true, parsed };
}

export async function pingEcosystemApp(rawUrl: string): Promise<{ httpStatus: number; body: PingResult }> {
  const checkedAt = new Date().toISOString();
  const check = validateExternalHttpsUrl(rawUrl);
  if (!check.valid || !check.parsed) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        status: 'unreachable',
        statusCode: null,
        latencyMs: null,
        checkedAt,
        error: check.reason || 'Invalid HTTPS URL.',
      },
    };
  }

  const targetUrl = check.parsed;
  const host = targetUrl.hostname.toLowerCase();
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;

  // DNS resolution SSRF defense
  if (net.isIP(bareHost) === 0) {
    try {
      const addresses = await dns.lookup(bareHost, { all: true, verbatim: true });
      if (!addresses.length || addresses.some((a) => isPrivateOrReservedIp(a.address))) {
        return {
          httpStatus: 400,
          body: {
            ok: false,
            status: 'unreachable',
            statusCode: null,
            latencyMs: null,
            checkedAt,
            error: 'Resolved IP address is private or disallowed.',
          },
        };
      }
    } catch {
      return {
        httpStatus: 200,
        body: {
          ok: false,
          status: 'unreachable',
          statusCode: null,
          latencyMs: null,
          checkedAt,
          error: 'Could not resolve hostname.',
        },
      };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const start = Date.now();

  const safeFetch = async (method: 'HEAD' | 'GET') =>
    fetch(targetUrl.toString(), {
      method,
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
        'User-Agent': 'NEXUS-Ecosystem-HealthCheck/1.0',
      },
    });

  try {
    let response = await safeFetch('HEAD');
    if (response.status === 405 || response.status === 501) {
      response = await safeFetch('GET');
    }
    const latencyMs = Date.now() - start;
    // Consider 2xx, 3xx (redirect to login/app), 401/403 (auth-gated app running) as online
    const isOnline = response.status >= 200 && response.status < 500 && response.status !== 404;
    return {
      httpStatus: 200,
      body: {
        ok: isOnline,
        status: isOnline ? 'online' : 'unreachable',
        statusCode: response.status,
        latencyMs,
        checkedAt,
      },
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const msg = err instanceof Error && err.name === 'AbortError' ? 'Connection timed out (5s).' : 'Connection failed.';
    return {
      httpStatus: 200,
      body: {
        ok: false,
        status: 'unreachable',
        statusCode: null,
        latencyMs,
        checkedAt,
        error: msg,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
