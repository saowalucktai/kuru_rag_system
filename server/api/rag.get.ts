export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const ragUrl = `${config.n8nBaseUrl}${config.ragUrl}`;

        if (!config.n8nBaseUrl || !config.ragUrl) {
            setResponseStatus(event, 500);
            return { error: 'RAG configuration missing' };
        }

        const response = await fetch(ragUrl, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${config.h256Key}`
            }
        });

        const text = await response.text();

        setResponseStatus(event, response.status);
        try {
            return JSON.parse(text);
        } catch {
            return { prompt: text };
        }
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
