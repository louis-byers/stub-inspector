// Runs in CloudFront Functions runtime 2.0. CloudFront skips it when the origin returns 400 or above.

function handleViewerResponse(event: ViewerResponseEvent): EdgeResponse {
  return { ...event.response, headers: { ...event.response.headers, ...SECURITY_HEADERS } };
}
