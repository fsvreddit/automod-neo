import { describe, it, beforeEach, vi } from "vitest";
import { getTotalReports, incrementTotalReports, resetTotalReports } from "./totalReportsTracking";
import assert from "assert";

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    incrBy: vi.fn(),
    ttl: vi.fn(),
    expire: vi.fn(),
}));

vi.mock("@devvit/web/server", () => ({
    redis: {
        get: mocks.get,
        set: mocks.set,
        del: mocks.del,
        incrBy: mocks.incrBy,
        ttl: mocks.ttl,
        expire: mocks.expire,
    },
}));

describe("totalReportsTracking", () => {
    const TEST_POST_ID = "t3_testpost123";
    const TEST_COMMENT_ID = "t1_testcomment456";

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe("incrementTotalReports", () => {
        it("increments total reports counter for post", async () => {
            mocks.incrBy.mockResolvedValueOnce(1);
            mocks.incrBy.mockResolvedValueOnce(2);
            mocks.incrBy.mockResolvedValueOnce(3);
            mocks.expire.mockResolvedValue(undefined);

            const result1 = await incrementTotalReports(TEST_POST_ID);
            assert.strictEqual(result1, 1, "First increment should return 1");

            const result2 = await incrementTotalReports(TEST_POST_ID);
            assert.strictEqual(result2, 2, "Second increment should return 2");

            const result3 = await incrementTotalReports(TEST_POST_ID);
            assert.strictEqual(result3, 3, "Third increment should return 3");

            // Verify expire was only called once (on first increment)
            assert.strictEqual(mocks.expire.mock.calls.length, 1, "expire should be called once");
        });

        it("increments total reports counter for comment", async () => {
            mocks.incrBy.mockResolvedValueOnce(1);
            mocks.incrBy.mockResolvedValueOnce(2);
            mocks.expire.mockResolvedValue(undefined);

            const result1 = await incrementTotalReports(TEST_COMMENT_ID);
            assert.strictEqual(result1, 1, "First increment should return 1");

            const result2 = await incrementTotalReports(TEST_COMMENT_ID);
            assert.strictEqual(result2, 2, "Second increment should return 2");

            assert.strictEqual(mocks.expire.mock.calls.length, 1, "expire should be called once");
        });
    });

    describe("getTotalReports", () => {
        it("returns 0 for posts/comments with no reports", async () => {
            mocks.get.mockResolvedValue(null);

            const total = await getTotalReports("t3_nonexistent");
            assert.strictEqual(total, 0, "Should return 0 for non-existent key");
        });

        it("returns correct total reports after increments", async () => {
            mocks.get.mockResolvedValue("2");

            const total = await getTotalReports(TEST_POST_ID);
            assert.strictEqual(total, 2, "Should return 2");
        });

        it("tracks different posts/comments independently", async () => {
            const postId = "t3_post123";
            const commentId = "t1_comment456";

            // First call returns 3, second returns 2
            mocks.get.mockResolvedValueOnce("3");
            mocks.get.mockResolvedValueOnce("2");

            const postTotal = await getTotalReports(postId);
            const commentTotal = await getTotalReports(commentId);

            assert.strictEqual(postTotal, 3, "Post should have 3 reports");
            assert.strictEqual(commentTotal, 2, "Comment should have 2 reports");
        });

        it("handles invalid cache values gracefully", async () => {
            mocks.get.mockResolvedValue("invalid");

            const total = await getTotalReports(TEST_POST_ID);
            assert.strictEqual(total, 0, "Should return 0 for invalid cached value");
        });
    });

    describe("Redis expiry", () => {
        it("sets expiry on first increment (key count = 1)", async () => {
            mocks.incrBy.mockResolvedValue(1);
            mocks.expire.mockResolvedValue(undefined);

            await incrementTotalReports(TEST_POST_ID);

            // Check that expire was called with correct parameters
            assert.strictEqual(mocks.expire.mock.calls.length, 1, "expire should be called once");
            const expireCall = mocks.expire.mock.calls[0];
            assert(expireCall, "Expected expire to have been called");
            assert.strictEqual(expireCall[0], `totalReports:${TEST_POST_ID}`, "Should set expiry on correct key");
            // 28 days in seconds = 2419200
            assert.strictEqual(expireCall[1], 28 * 24 * 60 * 60, "Should set expiry to 28 days");
        });

        it("does not call expire on subsequent increments", async () => {
            mocks.incrBy.mockResolvedValueOnce(1);
            mocks.incrBy.mockResolvedValueOnce(2);
            mocks.incrBy.mockResolvedValueOnce(3);
            mocks.expire.mockResolvedValue(undefined);

            await incrementTotalReports(TEST_POST_ID);
            await incrementTotalReports(TEST_POST_ID);
            await incrementTotalReports(TEST_POST_ID);

            // expire should only be called once (on first increment when result is 1)
            assert.strictEqual(mocks.expire.mock.calls.length, 1, "expire should only be called once");
        });
    });

    describe("resetTotalReports", () => {
        it("deletes the total reports key", async () => {
            mocks.del.mockResolvedValue(undefined);

            await resetTotalReports(TEST_POST_ID);

            assert.strictEqual(mocks.del.mock.calls.length, 1, "del should be called once");
            const delCall = mocks.del.mock.calls[0];
            assert(delCall, "Expected del to have been called");
            assert.strictEqual(delCall[0], `totalReports:${TEST_POST_ID}`, "Should delete correct key");
        });
    });
});
