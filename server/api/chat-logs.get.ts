export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const chatLogsUrl = `${config.n8nBaseUrl}${config.chatLogsUrl}`;

        if (!config.n8nBaseUrl || !config.chatLogsUrl) {
            setResponseStatus(event, 500);
            return { error: 'Chat logs configuration missing' };
        }

        const data = await $fetch(chatLogsUrl, {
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
