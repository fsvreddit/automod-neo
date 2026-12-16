import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

vi.mock("@devvit/web/server", () => ({
    context: { subredditName: "test" },
    reddit: {
        getCommentById: vi.fn(),
    },
    settings: {
        // eslint-disable-next-line @typescript-eslint/require-await
        get: vi.fn(async () => "UTC"),
    },
}));

vi.mock("@devvit/web/shared", () => ({
    isT3: (id: string) => id.startsWith("t3_"),
}));

vi.mock("../helpers", () => ({
    getDomainFromUrl: vi.fn(),
    isApprovedUser: vi.fn(),
    isModerator: vi.fn(),
    isRemovalRule: vi.fn(() => false),
    isSubredditNSFW: vi.fn(),
}));

import type { CommentV2 } from "@devvit/web/shared";
import { AutomodRuleChecker } from "./ruleChecker.js";

const comment = {
    id: "t1_comment",
    authorName: "example_author",
    body: "matching body",
    numReports: 0,
    parentId: "t3_parent",
    postId: "t3_parent",
    collapsedBecauseCrowdControl: false,
} as unknown as CommentV2;

describe("AutomodRuleChecker.checkComment", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-01-07T12:00:00.000Z"));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    it("treats an omitted rule type as any", async () => {
        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                search_conditions: [{
                    searchField: ["body"],
                    text: ["matching"],
                    options: {
                        search_method: "includes",
                        case_sensitive: false,
                        negate: false,
                    },
                }],
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        assert.equal(results.length, 1);
        assert.equal(results[0]?.rule.type, undefined);
    });

    it("matches when day_of_week includes the current day", async () => {
        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                day_of_week: ["wednesday"],
                search_conditions: [{
                    searchField: ["body"],
                    text: ["matching"],
                    options: {
                        search_method: "includes",
                        case_sensitive: false,
                        negate: false,
                    },
                }],
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        assert.equal(results.length, 1);
    });

    it("does not match when day_of_week excludes the current day", async () => {
        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                day_of_week: ["thursday"],
                search_conditions: [{
                    searchField: ["body"],
                    text: ["matching"],
                    options: {
                        search_method: "includes",
                        case_sensitive: false,
                        negate: false,
                    },
                }],
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        assert.equal(results.length, 0);
    });

    it("does not match when ~day_of_week contains the current day", async () => {
        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                "~day_of_week": ["wednesday"],
                search_conditions: [{
                    searchField: ["body"],
                    text: ["matching"],
                    options: {
                        search_method: "includes",
                        case_sensitive: false,
                        negate: false,
                    },
                }],
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        assert.equal(results.length, 0);
    });

    it("matches when ~day_of_week does not contain the current day", async () => {
        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                "~day_of_week": ["thursday"],
                search_conditions: [{
                    searchField: ["body"],
                    text: ["matching"],
                    options: {
                        search_method: "includes",
                        case_sensitive: false,
                        negate: false,
                    },
                }],
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        assert.equal(results.length, 1);
    });

    it("includes author search condition matches in returned matches for comments", async () => {
        const { reddit } = await import("@devvit/web/server");
        const mockReddit = vi.mocked(reddit);
        mockReddit.getUserByUsername = vi.fn().mockResolvedValue({
            id: "t2_user",
            username: "example_author",
            displayName: "example_author",
            about: "bio_text_matching_pattern",
            getSocialLinks () {
                return [];
            },
        });

        const checker = new AutomodRuleChecker({
            rules: [{
                moderators_exempt: false,
                author: {
                    search_conditions: [{
                        searchField: ["bio_text"],
                        text: ["matching"],
                        options: {
                            search_method: "includes",
                            case_sensitive: false,
                            negate: false,
                            regex: false,
                        },
                    }],
                },
            }],
        });

        const results = await checker.checkComment(comment, "example_author");

        // Should have matches from the author bio_text condition
        assert.equal(results.length, 1);
        assert.ok(results[0]);
        assert.equal(results[0].matches.length > 0, true);
        assert.equal(results[0].matches[0]?.category, "bio_text");
    });
});
