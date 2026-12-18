export interface TraceId {
    traceId: string;
}

export const APP_TRACE_ID_PREFIX = 'app-traceId-';

export function generateTraceId(traceId: string): TraceId {
    return {
        traceId: APP_TRACE_ID_PREFIX + traceId
    };
}
