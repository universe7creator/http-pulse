export const config = {
  runtime: 'edge'
};

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await req.json();
    const { urls, method = 'HEAD', timeout = 10000 } = body;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return new Response(JSON.stringify({ error: 'urls array is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (urls.length > 50) {
      return new Response(JSON.stringify({ error: 'Maximum 50 URLs allowed per batch' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const results = await Promise.all(
      urls.map(async (url) => {
        const startTime = Date.now();
        try {
          const response = await fetch(url, {
            method: method.toUpperCase(),
            redirect: 'follow',
            headers: { 'User-Agent': 'HTTP-Pulse/1.0' },
            signal: AbortSignal.timeout(timeout)
          });

          return {
            url: url,
            statusCode: response.status,
            ok: response.ok,
            responseTime: Date.now() - startTime
          };
        } catch (error) {
          return {
            url: url,
            statusCode: 0,
            ok: false,
            error: error.message,
            responseTime: Date.now() - startTime
          };
        }
      })
    );

    const successful = results.filter(r => r.ok).length;
    const failed = results.filter(r => !r.ok).length;
    const totalTime = results.reduce((sum, r) => sum + r.responseTime, 0);

    const response = {
      results: results,
      summary: {
        total: urls.length,
        successful: successful,
        failed: failed,
        averageResponseTime: Math.round(totalTime / urls.length)
      },
      timestamp: new Date().toISOString()
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      error: 'Batch check failed',
      message: error.message
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
