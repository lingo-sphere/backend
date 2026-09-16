/**
 * @file dns-fix.ts
 * @description Fix DNS resolution for MongoDB Atlas SRV connections
 *
 * Some systems have DNS configured to use localhost (127.0.0.1) which doesn't
 * have a DNS server running. This causes MongoDB Atlas SRV connections to fail.
 *
 * This module sets Google Public DNS (8.8.8.8) and Cloudflare DNS (1.1.1.1)
 * to ensure SRV record lookups work correctly.
 */

import dns from 'node:dns';

// Public DNS servers to use
const PUBLIC_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];

/**
 * Fix DNS settings for MongoDB Atlas SRV connections
 * Call this at the start of your application before any database connections
 */
export function fixDnsForAtlas(): void {
  // Set the DNS servers for all subsequent DNS lookups
  dns.setServers(PUBLIC_DNS_SERVERS);

  // Verify the servers were set
  const currentServers = dns.getServers();
  if (currentServers.length > 0) {
    console.log('[DNS-Fix] Using DNS servers:', currentServers.join(', '));
  } else {
    console.warn('[DNS-Fix] Warning: No DNS servers configured');
  }
}

/**
 * Test DNS resolution (useful for debugging)
 */
export async function testDnsResolution(hostname: string): Promise<string | null> {
  try {
    const addresses = await dns.promises.resolve4(hostname);
    return addresses[0] || null;
  } catch {
    return null;
  }
}
