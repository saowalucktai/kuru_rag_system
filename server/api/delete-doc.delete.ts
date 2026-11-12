
export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);

        if (!config.n8nBaseUrl || !config.deleteDocs || !config.h256Key) {
            setResponseStatus(event, 500);
            return { error: 'Delete configuration missing' };
        }

        const deleteUrl = `${config.n8nBaseUrl}${config.deleteDocs}`;

        const body = await readBody(event);
        const filename = normalizeStorageKey(body?.filename);

        const validation = validateStorageKey(filename);

        if (!validation.valid) {
            setResponseStatus(event, 400);
            return {
                error: validation.error || 'Invalid filename'
            };
        }

        const response = await fetch(deleteUrl, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${config.h256Key}`
            },
            body: JSON.stringify({ filename })
        });

        const responseText = await response.text();

        let data: unknown;

        try {
            data = responseText
                ? JSON.parse(responseText)
                : { success: response.ok };
        } catch {
            data = {
                success: response.ok,
                message: responseText
            };
        }

        setResponseStatus(event, response.status);

        if (response.status === 204) {
            return;
        }

        return data;
    } catch (error) {
        setResponseStatus(event, 500);

        return {
            error: 'Internal server error',
            message: error instanceof Error
                ? error.message
                : 'Unknown error'
        };
    }
});
