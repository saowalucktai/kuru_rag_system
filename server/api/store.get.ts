export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const webhookUrl = `${config.n8nBaseUrl}${config.getDocs}`;

        if (!config.n8nBaseUrl || !config.getDocs) {
            setResponseStatus(event, 500);
            return { error: 'GET_DOCS configuration missing' };
        }

        const response = await fetch(webhookUrl, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${config.h256Key}`
            },
            cache: 'no-store'
        });

        if (!response.ok) {
            setResponseStatus(event, response.status);
            return { error: 'n8n error', status: response.status };
        }

        // Based on n8n's response format:
        // [ { "all_docs": [ "file1.pdf", "file2.pdf" ] } ]
        return await response.json();
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
