export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const logsUrl = `${config.n8nBaseUrl}${config.logsUrl}`;

        if (!config.n8nBaseUrl || !config.logsUrl) {
            setResponseStatus(event, 500);
            return { error: 'Logs configuration missing' };
        }

        const data = await $fetch(logsUrl, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${config.h256Key}`
            }
        });

        return data;
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
