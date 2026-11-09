// Klien ke backend monitoring (endpoint yang sudah ada: GET /api/applications/status-bot).

export function createBackendClient({ baseUrl, timeoutMs = 8000, fetchImpl = fetch }) {
  return {
    /** @returns {Promise<Array<{name: string, url: string, status: string|null}>>} */
    async getApplications() {
      const res = await fetchImpl(`${baseUrl}/api/applications/status-bot`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`backend membalas HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('format respons backend tidak dikenali');
      return data;
    },
  };
}
