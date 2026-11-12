export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const body = await readBody(event);
        const rawFilename = typeof body?.filename === 'string'
            ? body.filename
            : typeof body?.file === 'string'
                ? body.file
                : '';
        const filename = normalizeStorageKey(rawFilename);
        const webhookUrl = `${config.n8nBaseUrl}${config.getDocsContents}`;

        if (!config.n8nBaseUrl || !config.getDocsContents) {
            setResponseStatus(event, 500);
            return { error: 'GET_DOCS_CONTENTS configuration missing' };
        }

        const fileKeyValidation = validateStorageKey(filename);
        if (!fileKeyValidation.valid) {
            setResponseStatus(event, 400);
            return { error: fileKeyValidation.error || 'Invalid filename' };
        }

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.h256Key}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ filename }),
            cache: 'no-store'
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`n8n error: ${response.status} ${errorText}`);
        }

        const responseText = await response.text();
        let content = 'ไม่พบเนื้อหาในไฟล์นี้';

        try {
            const data = JSON.parse(responseText);

            if (Array.isArray(data)) {
                const firstItem = data[0];
                if (typeof firstItem === 'string') {
                    content = firstItem;
                } else if (firstItem && typeof firstItem === 'object') {
                    const values = Object.values(firstItem);
                    if (values.length > 0) content = String(values[0]);
                }
            } else if (typeof data === 'object' && data !== null) {
                if (data[filename]) {
                    content = String(data[filename]);
                } else {
                    const values = Object.values(data);
                    if (values.length > 0) content = String(values[0]);
                }
            } else {
                content = String(data);
            }
        } catch {
            content = responseText;
        }

        return { content };
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
