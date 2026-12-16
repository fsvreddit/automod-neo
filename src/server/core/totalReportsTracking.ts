import { redis } from "@devvit/web/server";
import { T1, T3 } from "@devvit/web/shared";

const TOTAL_REPORTS_KEY_PREFIX = "totalReports:";
const TOTAL_REPORTS_EXPIRY_DAYS = 28;

/**
 * Get the Redis key for tracking total reports on a post or comment
 */
function getTotalReportsKey (targetId: T1 | T3): string {
    return `${TOTAL_REPORTS_KEY_PREFIX}${targetId}`;
}

/**
 * Increment total reports counter when a new report comes in
 * Sets expiry on first report (when count becomes 1)
 */
export async function incrementTotalReports (targetId: T1 | T3): Promise<number> {
    const key = getTotalReportsKey(targetId);
    const result = await redis.incrBy(key, 1);

    // Set expiry only on first increment
    if (result === 1) {
        await redis.expire(key, TOTAL_REPORTS_EXPIRY_DAYS * 24 * 60 * 60);
    }

    return result;
}

/**
 * Get the total reports count for a post or comment
 */
export async function getTotalReports (targetId: T1 | T3): Promise<number> {
    const key = getTotalReportsKey(targetId);
    const value = await redis.get(key);
    if (value === undefined) {
        return 0;
    }

    const parsed = parseInt(value, 10);
    return isNaN(parsed) ? 0 : parsed;
}

/**
 * Reset total reports counter (useful for testing)
 */
export async function resetTotalReports (targetId: T1 | T3): Promise<void> {
    const key = getTotalReportsKey(targetId);
    await redis.del(key);
}
