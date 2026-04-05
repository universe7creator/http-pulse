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
  const sitemapUrl = url.searchParams.get('sitemapUrl');

  if (!sitemapUrl) {
    return new Response(JSON.stringify({ error: 'sitemapUrl parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    // Fetch sitemap
    const sitemapResponse = await fetch(sitemapUrl, {
      headers: { 'User-Agent': 'HTTP-Pulse/1.0' },
      signal: AbortSignal.timeout(30000)
    });

    if (!sitemapResponse.ok) {
      return new Response(JSON.stringify({
        error: 'Failed to fetch sitemap',
        statusCode: sitemapResponse.status
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const sitemapXml = await sitemapResponse.text();

    // Parse URLs from sitemap
    const urlMatches = sitemapXml.match(/<loc>([^<]+)<\/loc>/g);
    if (!urlMatches) {
      return new Response(JSON.stringify({
        error: 'No URLs found in sitemap'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const urls = urlMatches
      .map(match => match.replace(/<\/?loc>/g, ''))
      .slice(0, 50); // Limit to 50 URLs

    // Check each URL
    const results = await Promise.all(
      urls.map(async (url) => {
        try {
          const startTime = Date.now();
          const response = await fetch(url, {
            method: 'HEAD',
            redirect: 'follow',
            headers: { 'User-Agent': 'HTTP-Pulse/1.0' },
            signal: AbortSignal.timeout(10000)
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
            responseTime: 0
          };
        }
      })
    );

    const okCount = results.filter(r => r.ok).length;
    const errorCount = results.filter(r => !r.ok).length;
    const brokenUrls = results.filter(r => !r.ok);

    return new Response(JSON.stringify({
      sitemap: sitemapUrl,
      urlsChecked: urls.length,
      results: results,
      brokenUrls: brokenUrls,
      summary: {
        ok: okCount,
        errors: errorCount
      },
      timestamp: new Date().toISOString()
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      error: 'Sitemap check failed',
      message: error.message
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
