import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Security utility functions for input validation
 */

/**
 * Validate filename to prevent path traversal attacks
 * Only allows alphanumeric, dots, hyphens, and underscores
 * Prevents ../ or ./ sequences
 */
export const validateFilename = (filename: string): { valid: boolean; error?: string } => {
    if (!filename || typeof filename !== 'string') {
        return { valid: false, error: 'Filename cannot be empty' };
    }

    const trimmed = filename.trim();

    if (trimmed.length === 0 || trimmed.length > 255) {
        return { valid: false, error: 'Filename must be between 1 and 255 characters' };
    }

    if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
        return { valid: false, error: 'Filename cannot contain path traversal sequences' };
    }

    const safeFilenameRegex = /^[a-zA-Z0-9._\- ]+$/;
    if (!safeFilenameRegex.test(trimmed)) {
        return { valid: false, error: 'Filename contains invalid characters' };
    }

    if (trimmed.startsWith('.')) {
        return { valid: false, error: 'Hidden files are not allowed' };
    }

    return { valid: true };
};

/**
 * Validate a storage object key that may contain safe path segments.
 * Allows values like "rag-files/uuid" while still blocking traversal.
 */
export const validateStorageKey = (key: string): { valid: boolean; error?: string } => {
    if (!key || typeof key !== 'string') {
        return { valid: false, error: 'File key cannot be empty' };
    }

    const trimmed = normalizeStorageKey(key);

    if (trimmed.length === 0 || trimmed.length > 255) {
        return { valid: false, error: 'File key must be between 1 and 255 characters' };
    }

    if (trimmed.includes('\\') || trimmed.startsWith('/') || trimmed.endsWith('/')) {
        return { valid: false, error: 'File key contains invalid path separators' };
    }

    const segments = trimmed.split('/');
    const safeSegmentRegex = /^[\p{L}\p{M}\p{N}._\- ]+$/u;

    for (const segment of segments) {
        if (!segment || segment === '.' || segment === '..') {
            return { valid: false, error: 'File key cannot contain path traversal sequences' };
        }

        if (segment.startsWith('.')) {
            return { valid: false, error: 'Hidden files are not allowed' };
        }

        if (!safeSegmentRegex.test(segment)) {
            return { valid: false, error: 'File key contains invalid characters' };
        }
    }

    return { valid: true };
};

/**
 * Normalize a file identifier into a storage key.
 * Accepts raw keys like "rag-files/uuid" and public Supabase URLs.
 */
export const normalizeStorageKey = (value: string): string => {
    if (typeof value !== 'string') {
        return '';
    }

    const safeDecode = (input: string): string => {
        try {
            return decodeURIComponent(input);
        } catch {
            return input;
        }
    };

    const trimmed = value.trim();

    if (!trimmed) {
        return '';
    }

    if (!/^https?:\/\//i.test(trimmed)) {
        return safeDecode(trimmed);
    }

    try {
        const url = new URL(trimmed);
        const marker = '/storage/v1/object/public/';
        const markerIndex = url.pathname.indexOf(marker);

        if (markerIndex >= 0) {
            const keyPart = url.pathname.slice(markerIndex + marker.length);
            return safeDecode(keyPart.replace(/^\/+/, ''));
        }

        return safeDecode(url.pathname.replace(/^\/+/, ''));
    } catch {
        return trimmed;
    }
};

/**
 * Validate prompt input to prevent injection attacks
 */
export const validatePrompt = (prompt: string): { valid: boolean; error?: string } => {
    if (!prompt || typeof prompt !== 'string') {
        return { valid: false, error: 'Prompt cannot be empty' };
    }

    const trimmed = prompt.trim();

    if (trimmed.length === 0 || trimmed.length > 10000) {
        return { valid: false, error: 'Prompt must be between 1 and 10000 characters' };
    }

    return { valid: true };
};

/**
 * Generate secure signed session token
 * Returns: "randomToken.signature"
 * Signature is HMAC-SHA256 of the token using server secret
 */
export const generateSignedSessionToken = (secret: string): string => {
    const randomToken = randomBytes(32).toString('hex');
    const signature = createHmac('sha256', secret).update(randomToken).digest('hex');

    return `${randomToken}.${signature}`;
};

/**
 * Verify signed session token
 * Returns: true if token is valid, false otherwise
 */
export const verifySignedSessionToken = (token: string, secret: string): boolean => {
    try {
        const parts = token.split('.');
        if (parts.length !== 2) {
            return false;
        }

        const [randomToken, providedSignature] = parts;
        const expectedSignature = createHmac('sha256', secret).update(randomToken).digest('hex');

        return timingSafeEqual(Buffer.from(providedSignature), Buffer.from(expectedSignature));
    } catch {
        return false;
    }
};

/**
 * Sanitize error messages to prevent information disclosure
 */
export const sanitizeErrorMessage = (message: string, isDevelopment: boolean = false): string => {
    if (isDevelopment || process.env.NODE_ENV === 'development') {
        return message;
    }

    return 'An internal error occurred. Please try again later.';
};
