interface RateLimitRecord {
    count: number;
    reset: number;
}

const rateLimit = new Map<string, RateLimitRecord>();

const getRateLimit = (ip: string): RateLimitRecord => {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;

    const record = rateLimit.get(ip) || { count: 0, reset: now + windowMs };

    if (now > record.reset) {
        record.count = 0;
        record.reset = now + windowMs;
    }

    return record;
};

export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);

        const forwardedFor = getRequestHeader(event, 'x-forwarded-for');
        const ip = forwardedFor ? forwardedFor.split(',')[0] : (event.node.req.socket?.remoteAddress || 'unknown');

        const record = getRateLimit(ip);
        if (record.count >= 5) {
            setResponseStatus(event, 429);
            return { success: false, message: 'พยายามล็อคอินหลายครั้งเกินไป กรุณาลองใหม่อีกครั้งในภายหลัง' };
        }

        const { username, password } = await readBody(event);

        if (username === config.adminUsername && password === config.adminPassword) {
            rateLimit.delete(ip);

            const sessionToken = generateSignedSessionToken(config.sessionSecret);

            setCookie(event, 'admin_session', sessionToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                path: '/',
                maxAge: 60 * 60 * 24,
                sameSite: 'strict'
            });

            return { success: true, message: 'ล็อคอินเสร็จสิ้น' };
        }

        record.count += 1;
        rateLimit.set(ip, record);

        setResponseStatus(event, 401);
        return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
    } catch {
        setResponseStatus(event, 500);
        return { success: false, message: 'เกิดข้อผิดพลาดภายในระบบ' };
    }
});
