export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const ragUrl = `${config.n8nBaseUrl}${config.ragUrl}`;

        if (!config.n8nBaseUrl || !config.ragUrl) {
            setResponseStatus(event, 500);
            return { error: 'RAG configuration missing' };
        }

        const body = await readBody(event);
        const { prompt } = body || {};

        if (!prompt) {
            setResponseStatus(event, 400);
            return { error: 'Prompt is required' };
        }

        const response = await fetch(ragUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${config.h256Key}`
            },
            body: JSON.stringify({ prompt })
        });

        const data = await response.json();

        setResponseStatus(event, response.status);
        return data;
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
