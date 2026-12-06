export const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

export async function checkApiConnection() {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_BASE_URL to connect to LAHIT.');
  }

  const endpoint = new URL(`${apiBaseUrl.replace(/\/+$/, '')}/health/`);
  const useLocalHttp = __DEV__ && endpoint.protocol === 'http:';
  if ((endpoint.protocol !== 'https:' && !useLocalHttp) || endpoint.username || endpoint.password) {
    throw new Error('Use an HTTPS address for the LAHIT API.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(endpoint.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`The API returned HTTP ${response.status}.`);
    }

    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' ||
        !('status' in result) || result.status !== 'ok' ||
        !('apiVersion' in result) || result.apiVersion !== 'v1') {
      throw new Error('The server did not return the expected LAHIT API response.');
    }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Connection timed out. Check the API address and network.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
