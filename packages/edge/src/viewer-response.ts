// Runs in CloudFront Functions runtime 2.0. CloudFront skips it when the origin returns 400 or above.

function handleViewerResponse(event: ViewerResponseEvent): EdgeResponse {
  const originHeaders = event.response.headers;
  // The API sets its own cache rule. Files from S3 have none.
  const cacheControl = originHeaders['cache-control'];
  const headers = { ...originHeaders, ...SECURITY_HEADERS };
  return { ...event.response, headers: cacheControl ? { ...headers, 'cache-control': cacheControl } : headers };
}
