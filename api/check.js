export const config = {
  runtime: 'edge'
};

export default async function handler(req) {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const url = new URL(req.url);
  const targetUrl = url.searchParams.get('url');
  const method = url.searchParams.get('method') || 'HEAD';
  const followRedirects = url.searchParams.get('followRedirects') !== 'false';
  const timeout = parseInt(url.searchParams.get('timeout')) || 10000;

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const startTime = Date.now();
    const redirectChain = [];
    let currentUrl = targetUrl;
    let finalResponse = null;
    let redirects = 0;

    const fetchOptions = {
      method: method.toUpperCase(),
      redirect: followRedirects ? 'manual' : 'manual',
      headers: {
        'User-Agent': 'HTTP-Pulse/1.0'
      }
    };

    // Follow redirects manually to track chain
    const maxRedirects = 10;
    while (redirects < maxRedirects) {
      const response = await fetch(currentUrl, {
        ...fetchOptions,
        signal: AbortSignal.timeout(timeout)
      });

      if (response.status >= 300 && response.status < 400 && followRedirects) {
        const location = response.headers.get('location');
        if (location) {
          redirectChain.push({
            url: currentUrl,
            status: response.status,
            redirectTo: location
          });
          currentUrl = location.startsWith('http') ? location : new URL(location, currentUrl).href;
          redirects++;
          continue;
        }
      }

      finalResponse = response;
      break;
    }

    const responseTime = Date.now() - startTime;
    const headers = {};
    finalResponse.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const result = {
      url: targetUrl,
      finalUrl: currentUrl,
      statusCode: finalResponse.status,
      statusText: finalResponse.statusText,
      ok: finalResponse.ok,
      redirects: redirects,
      redirectChain: redirectChain,
      responseTime: responseTime,
      contentType: headers['content-type'] || null,
      contentLength: parseInt(headers['content-length']) || null,
      headers: headers,
      timestamp: new Date().toISOString()
    };

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60'
      }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      error: 'Check failed',
      message: error.message,
      url: targetUrl,
      timestamp: new Date().toISOString()
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
