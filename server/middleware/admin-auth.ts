export default defineEventHandler((event) => {
    const path = event.path || event.node.req.url || '';

    if (!path.startsWith('/admin')) {
        return;
    }

    const adminSession = getCookie(event, 'admin_session');

    if (!adminSession) {
        return sendRedirect(event, '/auth/login');
    }
});
