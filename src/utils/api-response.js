export function successResponse(data, message, { status = 200, meta } = {}) {
  return Response.json({
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  }, { status });
}
