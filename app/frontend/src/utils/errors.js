// Turn a FastAPI error response into a readable message.
// 400/403/404 send `detail` as a string; 422 validation errors send a list.
export function apiError(err, fallback = 'Something went wrong.') {
  const detail = err?.response?.data?.detail;
  if (!detail) return fallback;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map(d => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        return field ? `${String(field).replace(/_/g, ' ')}: ${d.msg}` : d.msg;
      })
      .join('; ');
  }
  return fallback;
}
