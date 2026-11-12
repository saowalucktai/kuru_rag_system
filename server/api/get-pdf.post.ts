type JsonLike = Record<string, unknown> | unknown[];

const extractPublicUrl = (payload: JsonLike): string => {
    if (Array.isArray(payload)) {
        for (const item of payload) {
            if (item && typeof item === 'object') {
                const url = extractPublicUrl(item as Record<string, unknown>);
                if (url) return url;
            }
        }
        return '';
    }

    if (payload && typeof payload === 'object') {
        const direct = (payload as Record<string, unknown>).publicUrl;
        if (typeof direct === 'string' && direct.trim()) {
            return direct.trim();
        }

        for (const value of Object.values(payload)) {
            if (value && typeof value === 'object') {
                const nested = extractPublicUrl(value as JsonLike);
                if (nested) return nested;
            }
        }
    }

    return '';
};

const parseJsonSafe = (value: string): unknown => {
    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
};

const extractStringField = (payload: JsonLike, fieldNames: string[]): string => {
    if (Array.isArray(payload)) {
        for (const item of payload) {
            if (item && typeof item === 'object') {
                const value = extractStringField(item as Record<string, unknown>, fieldNames);
                if (value) return value;
            }
        }
        return '';
    }

    if (payload && typeof payload === 'object') {
        for (const fieldName of fieldNames) {
            const direct = (payload as Record<string, unknown>)[fieldName];
            if (typeof direct === 'string' && direct.trim()) {
                return direct.trim();
            }
        }

        for (const value of Object.values(payload)) {
            if (value && typeof value === 'object') {
                const nested = extractStringField(value as JsonLike, fieldNames);
                if (nested) return nested;
            }
        }
    }

    return '';
};

export default defineEventHandler(async (event) => {
    try {
        const config = useRuntimeConfig(event);
        const body = await readBody(event);
        const rawFile = typeof body?.file === 'string'
            ? body.file
            : typeof body?.filename === 'string'
                ? body.filename
                : '';
        const file = normalizeStorageKey(rawFile);
        const webhookUrl = `${config.n8nBaseUrl}${config.getPdf}`;

        if (!config.n8nBaseUrl || !config.getPdf) {
            setResponseStatus(event, 500);
            return { error: 'GET_PDF configuration missing' };
        }

        const fileKeyValidation = validateStorageKey(file);
        if (!fileKeyValidation.valid) {
            setResponseStatus(event, 400);
            return { error: fileKeyValidation.error || 'Invalid file' };
        }

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.h256Key}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ file }),
            cache: 'no-store'
        });

        const responseText = await response.text();
        let data: JsonLike | null = null;

        if (responseText) {
            try {
                data = JSON.parse(responseText) as JsonLike;
            } catch {
                data = null;
            }
        }

        if (!response.ok) {
            setResponseStatus(event, response.status);
            return {
                error: 'n8n error',
                status: response.status,
                message: responseText || 'Unknown error from n8n'
            };
        }

        let publicUrl = '';
        let addedon = '';

        if (data) {
            publicUrl = extractPublicUrl(data);
            addedon = extractStringField(data, ['addedon', 'addedOn']);
        }

        if (!publicUrl && data && typeof data === 'object' && !Array.isArray(data)) {
            for (const value of Object.values(data)) {
                if (typeof value === 'string' && value.trim().startsWith('{')) {
                    const nested = parseJsonSafe(value);
                    if (nested && typeof nested === 'object') {
                        const nestedUrl = extractPublicUrl(nested as JsonLike);
                        if (nestedUrl) {
                            publicUrl = nestedUrl;
                            break;
                        }
                    }
                }
            }
        }

        if (!publicUrl && responseText && responseText.startsWith('http')) {
            publicUrl = responseText.trim();
        }

        if (!publicUrl) {
            const locationHeader = response.headers.get('location') || response.headers.get('Location');
            if (locationHeader && locationHeader.startsWith('http')) {
                publicUrl = locationHeader;
            }
        }

        if (!publicUrl) {
            setResponseStatus(event, 502);
            return {
                error: 'Public URL not found in response',
                raw: responseText || data || '',
                status: response.status,
                file,
                webhookUrl
            };
        }

        const responseFilename = data && !Array.isArray(data) && typeof (data as Record<string, unknown>).filename === 'string'
            ? (data as Record<string, unknown>).filename
            : file;

        return {
            publicUrl,
            filename: responseFilename,
            addedon: addedon || undefined
        };
    } catch (error) {
        setResponseStatus(event, 500);
        return { error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
});
