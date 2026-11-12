export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const webhookUrl = `${config.n8nBaseUrl}${config.n8nWebhookUrl}`;

        if (!config.n8nBaseUrl || !config.n8nWebhookUrl) {
            setResponseStatus(event, 500);
            return { error: 'Webhook configuration missing' };
        }

        const formData = await readFormData(event);

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.h256Key}`
            },
            body: formData
        });

        const responseText = await response.text();
        let data: unknown;

        try {
            data = responseText ? JSON.parse(responseText) : { status: 'success' };
        } catch {
            if (response.ok) {
                data = { message: 'Upload successful', rawResponse: responseText };
            } else {
                setResponseStatus(event, response.status);
                return {
                    error: 'n8n error',
                    status: response.status,
                    message: responseText.length > 200 ? 'Received an error page from n8n' : responseText
                };
            }
        }

        setResponseStatus(event, response.status);
        return data;
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
