/**
 * SSE (Server-Sent Events) parsing utility
 */

/**
 * Parse SSE events from a readable stream
 */
export async function parseSSEStream<T>(
    response: Response,
    onEvent: (event: T) => void
): Promise<void> {
    if (!response.body) return;

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
            if (line.startsWith('data: ')) {
                try {
                    const event = JSON.parse(line.slice(6)) as T;
                    onEvent(event);
                } catch {
                    // Skip malformed events
                }
            }
        }
    }
}
