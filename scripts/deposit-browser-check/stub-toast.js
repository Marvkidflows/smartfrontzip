const rec = (t) => (m) => { (window.__toasts = window.__toasts || []).push([t, String(m)]); };
export default Object.assign(rec('info'), { success: rec('success'), error: rec('error') });
