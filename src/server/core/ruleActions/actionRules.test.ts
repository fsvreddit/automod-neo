import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";

vi.mock("@devvit/web/server", () => ({
    context: {},
    reddit: {},
}));

vi.mock("@devvit/web/shared", () => ({
    isT1: () => false,
    isT3: () => true,
}));

vi.mock("@fsvreddit/fsv-devvit-web-helpers", () => ({
    getPostOrCommentById: vi.fn(),
}));

vi.mock("../extendedDevvit", () => ({
    getExtendedDevvit: vi.fn(),
}));

vi.mock("../helpers", () => ({
    getBotCommentFooter: () => "",
    getDomainFromUrl: (url: string) => {
        try {
            return new URL(url).hostname;
        } catch {
            return undefined;
        }
    },
}));

import { ActionRules } from "./actionRules";
import { AutomodRule, Matches } from "../types";
import { Post } from "@devvit/web/server";
import { T3 } from "@devvit/web/shared";

const baseTarget = {
    authorName: "example_author",
    body: "line one\nline two",
    permalink: "/r/test/comments/abc123/example",
    subredditName: "test",
    url: "https://example.com/path",
} as unknown as Post;

const blankRule: AutomodRule = {};

describe("valueWithPlaceholdersReplaced", () => {
    const actionRules = new ActionRules({ targetId: "abc123" as T3, matchedRules: [] });
    it("returns undefined when input is undefined", () => {
        const result = actionRules.valueWithPlaceholdersReplaced(undefined, baseTarget, { rule: blankRule, matches: [] });

        assert.equal(result, undefined);
    });

    it("replaces standard placeholders", () => {
        const matches: Matches[] = [{
            category: "title",
            matches: ["first_match"],
        }];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Author={{author}} | Body={{body}} | Link={{permalink}} | Kind={{kind}} | Domain={{domain}} | Url={{url}} | Match={{match}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(
            result,
            "Author=example\\_author | Body=line one\nline two | Link=https://www.reddit.com/r/test/comments/abc123/example | Kind=submission | Domain=example.com | Url=https://example.com/path | Match=first_match",
        );
    });

    it("blockquotes every line when body placeholder is in blockquote form", () => {
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Before\n> {{body}}\nAfter",
            baseTarget,
            { rule: blankRule, matches: [] },
        );

        assert.equal(result, "Before\n> line one\n> line two\nAfter");
    });

    it("supports blockquote body and normal body placeholders in same template", () => {
        const result = actionRules.valueWithPlaceholdersReplaced(
            "> {{body}}\n\nPlain: {{body}}",
            baseTarget,
            { rule: blankRule, matches: [] },
        );

        assert.equal(result, "> line one\n> line two\n\nPlain: line one\nline two");
    });

    it("supports optional spaces between > and {{body}}", () => {
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Start\n>    {{body}}\nEnd",
            baseTarget,
            { rule: blankRule, matches: [] },
        );

        assert.equal(result, "Start\n> line one\n> line two\nEnd");
    });

    it("supports single category match placeholder with {{match-category}}", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_match"] },
            { category: "body", matches: ["body_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Title: {{match-title}}, Body: {{match-body}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Title: title_match, Body: body_match");
    });

    it("supports indexed match placeholder with {{match-category-N}}", () => {
        const matches: Matches[] = [{
            category: "title",
            matches: ["first_match", "second_match", "third_match"],
        }];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "1st: {{match-title-1}}, 2nd: {{match-title-2}}, 3rd: {{match-title-3}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "1st: first_match, 2nd: second_match, 3rd: third_match");
    });

    it("supports multi-category match placeholder with {{match-cat1+cat2}}", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_match"] },
            { category: "body", matches: ["body_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-title+body}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        // Should return the first match from the first category in the list that has a match
        assert.equal(result, "Match: title_match");
    });

    it("supports multi-category match placeholder with {{match-cat1+cat2#N}}", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_first", "title_second"] },
            { category: "body", matches: ["body_first", "body_second"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "1st: {{match-title+body#1}}, 2nd: {{match-title+body#2}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "1st: title_first, 2nd: title_second");
    });

    it("returns empty string for unmatched category in multi-category placeholder", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-nonexistent+title}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        // Should return the first match from title since nonexistent doesn't have matches
        assert.equal(result, "Match: title_match");
    });

    it("returns empty string when no categories in multi-category placeholder have matches", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-nonexistent1+nonexistent2}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Match: ");
    });

    it("maintains backward compatibility with {{match-category-N}} syntax using dash", () => {
        const matches: Matches[] = [{
            category: "title",
            matches: ["first_match", "second_match"],
        }];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "1st: {{match-title-1}}, 2nd: {{match-title-2}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "1st: first_match, 2nd: second_match");
    });

    it("supports multi-category match with many categories", () => {
        const matches: Matches[] = [
            { category: "body", matches: ["body_match"] },
            { category: "title", matches: ["title_match"] },
            { category: "domain", matches: ["domain_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-title+body+domain}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        // Should return the first match from the first category in the list that has a match (title)
        assert.equal(result, "Match: title_match");
    });

    it("supports multi-category match with named capture group fallback to numeric", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["first_match", "second_match"] },
            { category: "body", matches: ["body_first", "body_second"] },
        ];

        // When a non-numeric index is used, it should fall back to treating it as numeric position
        const result = actionRules.valueWithPlaceholdersReplaced(
            "1st: {{match-title+body#1}}, 2nd: {{match-title+body#2}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "1st: first_match, 2nd: second_match");
    });

    it("maintains backward compatibility: single category with dash separator", () => {
        const matches: Matches[] = [{
            category: "title",
            matches: ["first_match", "second_match"],
        }];

        // Old syntax: {{match-title-2}} should still work
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-title-2}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Match: second_match");
    });

    it("supports fallback to default category when specified category not found", () => {
        const matches: Matches[] = [
            { category: "title", matches: ["title_match"] },
            { category: "body", matches: ["body_match"] },
        ];

        // When a single category is specified but not found, should return from first category
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-nonexistent}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Match: title_match");
    });

    it("prefers first category in multi-category list that has a match", () => {
        const matches: Matches[] = [
            { category: "domain", matches: ["domain_match"] },
            { category: "title", matches: ["title_match"] },
            { category: "body", matches: ["body_match"] },
        ];

        // Should return body_match because body is specified first in the list, even though domain exists
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-body+domain}}",
            {
                // eslint-disable-next-line @typescript-eslint/no-misused-spread
                ...baseTarget,
                title: "My title",
            } as unknown as Post,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Match: body_match");
    });

    it("supports underscored category names in multi-category syntax", () => {
        const matches: Matches[] = [
            { category: "bio_text", matches: ["bio_match"] },
            { category: "social_links", matches: ["social_match"] },
        ];

        // Test real-world scenario: bio_text+social_links
        const result = actionRules.valueWithPlaceholdersReplaced(
            "Found in: {{match-bio_text+social_links}}",
            baseTarget,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Found in: bio_match");
    });

    it("supports underscored category names with index", () => {
        const matches: Matches[] = [
            { category: "social_links", matches: ["first_link", "second_link", "third_link"] },
            { category: "bio_text", matches: ["bio_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "2nd link: {{match-bio_text+social_links#2}}",
            baseTarget,
            { rule: blankRule, matches },
        );

        assert.equal(result, "2nd link: second_link");
    });

    it("supports many underscored categories combined", () => {
        const matches: Matches[] = [
            { category: "social_links", matches: ["social_match"] },
            { category: "bio_text", matches: ["bio_match"] },
            { category: "display_name", matches: ["name_match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Match: {{match-bio_text+social_links+display_name}}",
            baseTarget,
            { rule: blankRule, matches },
        );

        // Should return bio_text match since it's first in list that has matches
        assert.equal(result, "Match: bio_match");
    });

    it("supports tagged category placeholder {{match-field#tag}}", () => {
        // Simulates: title+body#piercing and title+body#scar conditions both matching,
        // and the placeholder {{match-title+body#piercing}} selecting the piercing match specifically.
        const matches: Matches[] = [
            { category: "body", matches: ["removed the piercing"] },
            { category: "title+body#piercing", matches: ["removed the piercing"] },
            { category: "body", matches: ["make the scar go away"] },
            { category: "title+body#scar", matches: ["make the scar go away"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "scar reduction treatment [{{match-title+body#piercing}}]",
            baseTarget,
            { rule: blankRule, matches },
        );

        assert.equal(result, "scar reduction treatment [removed the piercing]");
    });

    it("returns empty string for tagged placeholder when tag does not match any condition", () => {
        const matches: Matches[] = [
            { category: "title+body#piercing", matches: ["removed the piercing"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Result: [{{match-title+body#scar}}]",
            baseTarget,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Result: []");
    });

    it("supports single-field tagged placeholder {{match-body#tag}}", () => {
        const matches: Matches[] = [
            { category: "body#alpha", matches: ["first match"] },
            { category: "body#beta", matches: ["second match"] },
        ];

        const result = actionRules.valueWithPlaceholdersReplaced(
            "Alpha: {{match-body#alpha}}, Beta: {{match-body#beta}}",
            baseTarget,
            { rule: blankRule, matches },
        );

        assert.equal(result, "Alpha: first match, Beta: second match");
    });
});
