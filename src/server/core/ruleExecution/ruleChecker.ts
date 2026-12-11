import { Comment, Post, reddit, settings, User, UserSocialLink } from "@devvit/web/server";
import { CommentV2, isT1, isT3, T1, T3 } from "@devvit/web/shared";
import { Author, AutomodMatch, AutomodRule, Matches, PostOrCommentCondition, RedditData, SearchableText } from "../types";
import { getDomainFromUrl, isApprovedUser, isModerator, isRemovalRule, isSubredditNSFW, isUserBanned, sendMessageToWebhook } from "../helpers";
import { meetsDateThreshold, meetsNumericThreshold } from "./thresholdChecks";
import { subMonths } from "date-fns";
import { anySearchConditionMatchesInput, commentMatchesStandardCondition, postMatchesStandardCondition, searchConditionsMatchInput } from ".";
import { AppSetting } from "../appSettings";
import { TZDate } from "@date-fns/tz/date";
import markdownEscape from "markdown-escape";
import { getTotalReports } from "../totalReportsTracking";

interface UserFlair {
    flairText?: string;
    flairCssClass?: string;
    flairTemplateId?: string;
}

export interface AutomodRuleCheckerOpts {
    rules: AutomodRule[];
    post?: Post;
    comment?: Comment;
}

export class AutomodRuleChecker {
    private rules: AutomodRule[];

    private posts: Record<string, Post> = {};
    private comments: Record<string, Comment> = {};
    private users: Record<string, User> = {};
    private userFlair: Record<string, UserFlair | undefined> = {};
    private userSocialLinks: Record<string, UserSocialLink[]> = {};
    private userIsApprovedUser: Record<string, boolean> = {};
    private userIsModerator: Record<string, boolean> = {};
    private userIsBanned: Record<string, boolean> = {};
    private userSubredditKarma: Record<string, { fromComments: number; fromPosts: number }> = {};

    private verboseLogs = false;
    private logToWebhookRuleName: string | undefined = undefined;

    constructor (opts: AutomodRuleCheckerOpts) {
        this.rules = opts.rules;

        if (opts.post) {
            this.posts[opts.post.id] = opts.post;
        }

        if (opts.comment) {
            this.comments[opts.comment.id] = opts.comment;
        }
    }

    private async getUserByUsername (username: string): Promise<User | undefined> {
        if (!this.users[username]) {
            let user: User | undefined;
            try {
                user = await reddit.getUserByUsername(username);
            } catch (e) {
                const message = e instanceof Error ? e.message : String(e);
                console.error(`Error fetching user by username ${username}: ${message}`);
            }

            if (user) {
                this.users[username] = user;
            }
        }

        return this.users[username];
    }

    private async getUserFlair (user: User, targetId: T1 | T3): Promise<UserFlair | undefined> {
        if (!(user.username in this.userFlair)) {
            let target: Post | Comment;
            if (isT1(targetId)) {
                target = await this.getCommentById(targetId);
            } else {
                target = await this.getPostById(targetId);
            }

            this.userFlair[user.username] = {
                flairText: target.authorFlair?.text,
                flairCssClass: target.authorFlair?.cssClass,
                flairTemplateId: target.authorFlair?.templateId,
            };
        }

        return this.userFlair[user.username];
    }

    private async getUserSocialLinks (username: string): Promise<UserSocialLink[]> {
        if (!this.userSocialLinks[username]) {
            const user = await this.getUserByUsername(username);
            if (user) {
                this.userSocialLinks[username] = await user.getSocialLinks();
            }
        }

        return this.userSocialLinks[username] ?? [];
    }

    private async getIsUserApprovedUser (username: string): Promise<boolean> {
        let isSubmitter = this.userIsApprovedUser[username];
        if (isSubmitter !== undefined) {
            return isSubmitter;
        }

        isSubmitter = await isApprovedUser(username);
        this.userIsApprovedUser[username] = isSubmitter;
        return isSubmitter;
    }

    private async getIsUserModerator (username: string): Promise<boolean> {
        let isMod = this.userIsModerator[username];
        if (isMod !== undefined) {
            return isMod;
        }

        isMod = await isModerator(username);
        this.userIsModerator[username] = isMod;
        return isMod;
    }

    private async getIsUserBanned (username: string): Promise<boolean> {
        let isBanned = this.userIsBanned[username];
        if (isBanned !== undefined) {
            return isBanned;
        }

        isBanned = await isUserBanned(username);
        this.userIsBanned[username] = isBanned;
        return isBanned;
    }

    private async getUserSubredditKarma (user: User): Promise<{ fromComments: number; fromPosts: number }> {
        let karma = this.userSubredditKarma[user.username];
        if (karma !== undefined) {
            return karma;
        }

        const subredditKarma = await reddit.getUserKarmaFromCurrentSubreddit(user.username);
        karma = {
            fromComments: subredditKarma.fromComments ?? 0,
            fromPosts: subredditKarma.fromPosts ?? 0,
        };

        this.userSubredditKarma[user.username] = karma;
        return karma;
    }

    private async getPostById (postId: T3): Promise<Post> {
        if (!this.posts[postId]) {
            const post = await reddit.getPostById(postId);
            this.posts[postId] = post;
        }

        return this.posts[postId];
    }

    private async getCommentById (commentId: T1): Promise<Comment> {
        if (!this.comments[commentId]) {
            const comment = await reddit.getCommentById(commentId);
            this.comments[commentId] = comment;
        }

        return this.comments[commentId];
    }

    public getRedditData (): RedditData {
        return {
            posts: this.posts,
            comments: this.comments,
            users: this.users,
        };
    }

    private verboseLogOutput = new Map<string, string[]>();

    private log (message: string, checkContext?: string): void {
        let logMessage: string;
        if (checkContext) {
            logMessage = `Verbose Logs [${checkContext}]: ${message}`;
        } else {
            logMessage = `Verbose Logs: ${message}`;
        }

        if (this.verboseLogs) {
            console.log(logMessage);
        }

        if (this.logToWebhookRuleName) {
            if (!this.verboseLogOutput.has(this.logToWebhookRuleName)) {
                this.verboseLogOutput.set(this.logToWebhookRuleName, [logMessage]);
            } else {
                this.verboseLogOutput.get(this.logToWebhookRuleName)?.push(logMessage);
            }
        }
    }

    private getTextWithoutBlockquotes (text: string): string {
        const textLines: string[] = text.split("\n");
        const textWithoutBlockquotes: string[] = [];
        for (const line of textLines) {
            if (!line.trim().startsWith(">")) {
                textWithoutBlockquotes.push(line);
            }
        }
        return textWithoutBlockquotes.join("\n");
    }

    private shouldStop (rule: AutomodRule): boolean {
        if (rule.stop_on_match !== undefined) {
            return rule.stop_on_match;
        }

        return isRemovalRule(rule);
    }

    private getDistinctSearchFields (textSearchConditions: SearchableText[]): Set<string> {
        const conditions = new Set<string>();
        for (const condition of textSearchConditions) {
            for (const field of condition.searchField) {
                conditions.add(field);
            }
        }
        return conditions;
    }

    private configuredTimeZone: string | undefined;

    private async isMatchingDayOfWeek (rule: AutomodRule): Promise<boolean> {
        if (!rule.day_of_week && !rule["~day_of_week"]) {
            return true;
        }

        this.configuredTimeZone ??= await settings.get<string>(AppSetting.TimeZone).then((value) => {
            const trimmed = value?.trim();
            if (!trimmed) {
                return "UTC";
            }

            return trimmed;
        });

        const currentDayOfWeek = TZDate.tz(this.configuredTimeZone ?? "UTC").toLocaleString("en-US", { weekday: "long" }).toLowerCase();

        const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday"];
        const weekends = ["saturday", "sunday"];

        if (rule.day_of_week) {
            const dayOfWeekCheck = rule.day_of_week as string[];
            return dayOfWeekCheck.includes(currentDayOfWeek)
                || (dayOfWeekCheck.includes("weekday") && weekdays.includes(currentDayOfWeek))
                || (dayOfWeekCheck.includes("weekend") && weekends.includes(currentDayOfWeek));
        } else {
            const notDayOfWeekCheck = rule["~day_of_week"] as string[];
            return !notDayOfWeekCheck.includes(currentDayOfWeek)
                && !(notDayOfWeekCheck.includes("weekday") && weekdays.includes(currentDayOfWeek))
                && !(notDayOfWeekCheck.includes("weekend") && weekends.includes(currentDayOfWeek));
        }
    }

    private async authorMatchesCondition (username: string, targetId: T1 | T3, authorCondition: Author, checkContext?: string): Promise<Matches[] | undefined> {
        if (authorCondition.is_contributor !== undefined) {
            if (await this.getIsUserApprovedUser(username) !== authorCondition.is_contributor) {
                this.log(`${username} does not match is_contributor condition (${authorCondition.is_contributor}).`, checkContext);
                return;
            }
        }

        if (authorCondition.is_moderator !== undefined) {
            if (await this.getIsUserModerator(username) !== authorCondition.is_moderator) {
                this.log(`${username} does not match is_moderator condition (${authorCondition.is_moderator}).`, checkContext);
                return;
            }
        }

        if (authorCondition.is_banned !== undefined) {
            if (await this.getIsUserBanned(username) !== authorCondition.is_banned) {
                this.log(`${username} does not match is_banned condition (${authorCondition.is_banned}).`, checkContext);
                return;
            }
        }

        const user = await this.getUserByUsername(username);
        if (!user) {
            this.log(`${username} not found for author condition check.`, checkContext);
            return;
        }

        // Simple checks for author conditions
        if (authorCondition.is_nsfw !== undefined) {
            if (user.nsfw !== authorCondition.is_nsfw) {
                this.log(`${username} does not match is_nsfw condition (${authorCondition.is_nsfw}).`, checkContext);
                return;
            }
        }

        if (authorCondition.has_verified_email !== undefined) {
            if (user.hasVerifiedEmail !== authorCondition.has_verified_email) {
                this.log(`${username} does not match has_verified_email condition (${authorCondition.has_verified_email}).`, checkContext);
                return;
            }
        }

        if (authorCondition.is_gold !== undefined) {
            if (user.hasRedditPremium !== authorCondition.is_gold) {
                this.log(`${username} does not match is_gold condition (${authorCondition.is_gold}).`, checkContext);
                return;
            }
        }

        let anyThresholdMatched: boolean | undefined = undefined;

        if (authorCondition.comment_karma !== undefined) {
            if (!meetsNumericThreshold(user.commentKarma, authorCondition.comment_karma)) {
                this.log(`${username} does not match comment_karma condition (${authorCondition.comment_karma}).`, checkContext);
                if (!authorCondition.satisfy_any_threshold) {
                    return;
                } else {
                    anyThresholdMatched ??= false;
                }
            } else {
                anyThresholdMatched = true;
            }
        }

        if (authorCondition.post_karma !== undefined) {
            if (!meetsNumericThreshold(user.linkKarma, authorCondition.post_karma)) {
                this.log(`${username} does not match post_karma condition (${authorCondition.post_karma}).`, checkContext);
                if (!authorCondition.satisfy_any_threshold) {
                    return;
                } else {
                    anyThresholdMatched ??= false;
                }
            } else {
                anyThresholdMatched = true;
            }
        }

        if (authorCondition.combined_karma !== undefined) {
            const combinedKarma = user.commentKarma + user.linkKarma;
            if (!meetsNumericThreshold(combinedKarma, authorCondition.combined_karma)) {
                this.log(`${username} does not match combined_karma condition (${authorCondition.combined_karma}).`, checkContext);
                if (!authorCondition.satisfy_any_threshold) {
                    return;
                } else {
                    anyThresholdMatched ??= false;
                }
            } else {
                anyThresholdMatched = true;
            }
        }

        if (authorCondition.account_age !== undefined) {
            if (!meetsDateThreshold(user.createdAt, authorCondition.account_age)) {
                this.log(`${username} does not match account_age condition (${authorCondition.account_age}).`, checkContext);
                if (!authorCondition.satisfy_any_threshold) {
                    return;
                } else {
                    anyThresholdMatched ??= false;
                }
            } else {
                anyThresholdMatched = true;
            }
        }

        // More expensive checks that need async calls. Run last to allow for early exit
        if (authorCondition.combined_subreddit_karma !== undefined || authorCondition.comment_subreddit_karma !== undefined || authorCondition.post_subreddit_karma !== undefined) {
            const subredditKarma = await this.getUserSubredditKarma(user);

            if (authorCondition.comment_subreddit_karma !== undefined) {
                if (!meetsNumericThreshold(subredditKarma.fromComments, authorCondition.comment_subreddit_karma)) {
                    this.log(`${username} does not match comment_subreddit_karma condition (${authorCondition.comment_subreddit_karma}).`, checkContext);
                    if (!authorCondition.satisfy_any_threshold) {
                        return;
                    } else {
                        anyThresholdMatched ??= false;
                    }
                } else {
                    anyThresholdMatched = true;
                }
            }

            if (authorCondition.post_subreddit_karma !== undefined) {
                if (!meetsNumericThreshold(subredditKarma.fromPosts, authorCondition.post_subreddit_karma)) {
                    this.log(`${username} does not match post_subreddit_karma condition (${authorCondition.post_subreddit_karma}).`, checkContext);
                    if (!authorCondition.satisfy_any_threshold) {
                        return;
                    } else {
                        anyThresholdMatched ??= false;
                    }
                } else {
                    anyThresholdMatched = true;
                }
            }

            if (authorCondition.combined_subreddit_karma !== undefined) {
                const combinedSubredditKarma = subredditKarma.fromComments + subredditKarma.fromPosts;
                if (!meetsNumericThreshold(combinedSubredditKarma, authorCondition.combined_subreddit_karma)) {
                    this.log(`${username} does not match combined_subreddit_karma condition (${authorCondition.combined_subreddit_karma}).`, checkContext);
                    if (!authorCondition.satisfy_any_threshold) {
                        return;
                    } else {
                        anyThresholdMatched ??= false;
                    }
                } else {
                    anyThresholdMatched = true;
                }
            }
        }

        if (authorCondition.satisfy_any_threshold && anyThresholdMatched === false) {
            this.log(`${username} does not match any threshold conditions.`, checkContext);
            return;
        }

        // Search conditions
        const searchFields: Record<string, string | string[]> = {
            id: user.id,
            name: user.username,
            display_name: user.displayName,
            bio_text: user.about,
        };

        const distinctSearchFields = this.getDistinctSearchFields(authorCondition.search_conditions ?? []);
        if (distinctSearchFields.has("social_links") || distinctSearchFields.has("social_link_title")) {
            const socialLinks = await this.getUserSocialLinks(user.username);
            searchFields.social_links = socialLinks.map(link => link.outboundUrl);
            searchFields.social_link_title = socialLinks.map(link => link.title);
        }

        if (distinctSearchFields.has("flair_text") || distinctSearchFields.has("flair_css_class") || distinctSearchFields.has("flair_template_id")) {
            const userFlair = await this.getUserFlair(user, targetId);
            if (userFlair?.flairText) {
                searchFields.flair_text = userFlair.flairText;
            }
            if (userFlair?.flairCssClass) {
                searchFields.flair_css_class = userFlair.flairCssClass;
            }
            if (userFlair?.flairTemplateId) {
                searchFields.flair_template_id = userFlair.flairTemplateId;
            }
        }

        const matched = searchConditionsMatchInput(searchFields, authorCondition.search_conditions ?? []);
        if (!matched) {
            this.log(`${username} does not match author search conditions: ${authorCondition.search_conditions?.map(condition => condition.searchField).join(", ")}.`, checkContext);
        }

        return matched;
    }

    private getParagraphCount (input: string | undefined): number {
        if (!input) {
            return 0;
        }

        const paragraphs = input.split("\n").filter(paragraph => paragraph.trim() !== "");
        return paragraphs.length;
    }

    public async checkPostAgainstCondition (post: Post, rule: PostOrCommentCondition, checkContext?: string): Promise<Matches[] | undefined> {
        if (rule.standard !== undefined) {
            if (!postMatchesStandardCondition(post, rule.standard)) {
                this.log(`${post.id} does not match standard condition (${rule.standard}).`, checkContext);
                return;
            }
        }

        if (rule.is_nsfw !== undefined) {
            if (post.nsfw !== rule.is_nsfw) {
                this.log(`${post.id} does not match is_nsfw condition (${rule.is_nsfw}).`, checkContext);
                return;
            }
        }

        if (rule.is_edited !== undefined) {
            if (post.edited !== rule.is_edited) {
                this.log(`${post.id} does not match is_edited condition (${rule.is_edited}).`, checkContext);
                return;
            }
        }

        if (rule.is_locked !== undefined) {
            if (post.locked !== rule.is_locked) {
                this.log(`${post.id} does not match is_locked condition (${rule.is_locked}).`, checkContext);
                return;
            }
        }

        if (rule.is_gallery !== undefined) {
            if ((post.gallery.length > 0) !== rule.is_gallery) {
                this.log(`${post.id} does not match is_gallery condition (${rule.is_gallery}).`, checkContext);
                return;
            }
        }

        if (rule.past_archive_date !== undefined) {
            const isPastArchiveDate = post.createdAt < subMonths(new Date(), 18);
            if (isPastArchiveDate !== rule.past_archive_date) {
                this.log(`${post.id} does not match past_archive_date condition (${rule.past_archive_date}).`, checkContext);
                return;
            }
        }

        if (rule.is_approved !== undefined) {
            if (post.approved !== rule.is_approved) {
                this.log(`${post.id} does not match is_approved condition (${rule.is_approved}).`, checkContext);
                return;
            }
        }

        const isCrossPost = post.crosspostParentId !== undefined;
        let postBody: string | undefined;
        if (isCrossPost) {
            const crosspostParent = await this.getPostById(post.crosspostParentId);
            postBody = crosspostParent.body && rule.ignore_blockquotes ? this.getTextWithoutBlockquotes(crosspostParent.body) : crosspostParent.body;
        } else {
            postBody = post.body && rule.ignore_blockquotes ? this.getTextWithoutBlockquotes(post.body) : post.body;
        }

        const postBodyLength = postBody?.length ?? 0;

        if (rule.body_shorter_than !== undefined) {
            if (postBodyLength >= rule.body_shorter_than) {
                this.log(`${post.id} does not match body_shorter_than condition (${rule.body_shorter_than}).`, checkContext);
                return;
            }
        }

        if (rule.body_longer_than !== undefined) {
            if (postBodyLength <= rule.body_longer_than) {
                this.log(`${post.id} does not match body_longer_than condition (${rule.body_longer_than}).`, checkContext);
                return;
            }
        }

        if (rule.paragraph_count !== undefined) {
            const paragraphCount = this.getParagraphCount(postBody);
            const meetsThreshold = meetsNumericThreshold(paragraphCount, rule.paragraph_count);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match paragraph_count condition (${rule.paragraph_count}).`, checkContext);
                return;
            }
        }

        if (rule.subreddit?.search_conditions && rule.subreddit.search_conditions.length > 0) {
            const subredditMatches = anySearchConditionMatchesInput(post.subredditName, rule.subreddit.search_conditions);
            if (!subredditMatches) {
                this.log(`${post.id} does not match subreddit search conditions (${rule.subreddit.search_conditions.map(condition => condition.searchField).join(", ")}).`, checkContext);
                return;
            }
        }

        if (rule.subreddit?.is_nsfw !== undefined) {
            const isSubredditNSFWResult = await isSubredditNSFW(post.subredditName);
            if (isSubredditNSFWResult !== rule.subreddit.is_nsfw) {
                this.log(`${post.id} does not match subreddit is_nsfw condition (${rule.subreddit.is_nsfw}).`, checkContext);
                return;
            }
        }

        if (rule.is_poll !== undefined) {
            if ((post.pollData !== undefined) !== rule.is_poll) {
                this.log(`${post.id} does not match is_poll condition (${rule.is_poll}).`, checkContext);
                return;
            }
        }

        if (rule.reports !== undefined) {
            if (post.numberOfReports < rule.reports) {
                this.log(`${post.id} does not match reports condition (${rule.reports}).`, checkContext);
                return;
            }
        }

        if (rule.total_reports !== undefined) {
            const totalReports = await getTotalReports(post.id);
            const meetsThreshold = meetsNumericThreshold(totalReports, rule.total_reports);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match total_reports condition (${rule.total_reports}).`, checkContext);
                return;
            }
        }

        if (rule.poll_option_count !== undefined) {
            if (!post.pollData) {
                this.log(`${post.id} does not have poll data, but poll_option_count condition is specified.`, checkContext);
                return;
            }
            const pollOptionCount = post.pollData.options.length;
            const meetsThreshold = meetsNumericThreshold(pollOptionCount, rule.poll_option_count);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match poll_option_count condition (${rule.poll_option_count}).`, checkContext);
                return;
            }
        }

        if (rule.age !== undefined) {
            const meetsThreshold = meetsDateThreshold(post.createdAt, rule.age);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match age condition (${rule.age}).`, checkContext);
                return;
            }
        }

        if (rule.comment_count !== undefined) {
            const meetsThreshold = meetsNumericThreshold(post.numberOfComments, rule.comment_count);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match comment_count condition (${rule.comment_count}).`, checkContext);
                return;
            }
        }

        if (rule.image_count !== undefined) {
            const meetsThreshold = meetsNumericThreshold(post.gallery.length, rule.image_count);
            if (!meetsThreshold) {
                this.log(`${post.id} does not match image_count condition (${rule.image_count}).`, checkContext);
                return;
            }
        }

        const matches: Matches[] = [];

        const searchFields: Record<string, string | string[]> = {
            id: post.id,
            title: post.title,
        };

        const distinctSearchFields = this.getDistinctSearchFields(rule.search_conditions ?? []);

        if (postBody) {
            searchFields.body = postBody;
        }

        if (post.pollData && distinctSearchFields.has("poll_option_text")) {
            searchFields.poll_option_text = post.pollData.options.map(option => option.text);
        }

        if (isCrossPost && (distinctSearchFields.has("domain") || distinctSearchFields.has("url"))) {
            const crosspostParent = await this.getPostById(post.crosspostParentId);
            const crossPostIsSelfPost = crosspostParent.url.includes(crosspostParent.permalink);
            if (crossPostIsSelfPost) {
                searchFields.domain = `self.${crosspostParent.subredditName}`;
            } else {
                const domain = getDomainFromUrl(crosspostParent.url);
                if (domain) {
                    searchFields.domain = domain;
                }
            }
            searchFields.url = crosspostParent.url;
        } else {
            const isSelfPost = post.url.includes(post.permalink);
            if (isSelfPost) {
                searchFields.domain = `self.${post.subredditName}`;
            } else {
                const domain = getDomainFromUrl(post.url);
                if (domain) {
                    searchFields.domain = domain;
                }
            }
            searchFields.url = post.url;
        }

        if (post.flair?.text) {
            searchFields.flair_text = post.flair.text;
        }

        if (post.flair?.cssClass) {
            searchFields.flair_css_class = post.flair.cssClass;
        }

        if (post.flair?.templateId) {
            searchFields.flair_template_id = post.flair.templateId;
        }

        if (post.crosspostParentId && distinctSearchFields.has("crosspost_title")) {
            const crossPost = await this.getPostById(post.crosspostParentId);
            searchFields.crosspost_title = crossPost.title;
        }

        if (distinctSearchFields.has("media_author") && post.secureMedia?.oembed?.authorName) {
            searchFields.media_author = post.secureMedia.oembed.authorName;
        }

        if (distinctSearchFields.has("media_author_url") && post.secureMedia?.oembed?.authorUrl) {
            searchFields.media_author_url = post.secureMedia.oembed.authorUrl;
        }

        if (distinctSearchFields.has("media_title") && post.secureMedia?.oembed?.title) {
            searchFields.media_title = post.secureMedia.oembed.title;
        }

        if (distinctSearchFields.has("user_report_reason") && post.userReportReasons.length > 0) {
            searchFields.user_report_reason = post.userReportReasons;
        }

        if (distinctSearchFields.has("mod_report_reason") && post.modReports.length > 0) {
            searchFields.mod_report_reason = post.modReports.map(report => report.reason);
        }

        const searchMatches = searchConditionsMatchInput(searchFields, rule.search_conditions ?? []);
        if (!searchMatches) {
            this.log(`${post.id} does not match search conditions (${rule.search_conditions?.map(condition => condition.searchField).join(", ")}).`, checkContext);
            return;
        }
        matches.push(...searchMatches);

        // Crosspost checks
        if (rule.crosspost_id !== undefined) {
            if (!rule.crosspost_id.some(id => post.crosspostParentId === `t3_${id}`)) {
                this.log(`${post.id} does not match crosspost_id condition (${rule.crosspost_id}).`, checkContext);
                return;
            }
        }

        if (rule.crosspost_author !== undefined) {
            if (!post.crosspostParentId) {
                this.log(`${post.id} does not have a crosspost parent, but crosspost_author condition is specified.`, checkContext);
                return;
            }

            const crossPost = await this.getPostById(post.crosspostParentId);
            const crosspostAuthorMatches = await this.authorMatchesCondition(crossPost.authorName, crossPost.id, rule.crosspost_author);
            if (!crosspostAuthorMatches) {
                this.log(`${post.id} does not match crosspost_author condition.`, checkContext);
                return;
            }
        }

        if ((rule.crosspost_subreddit?.search_conditions && rule.crosspost_subreddit.search_conditions.length > 0) || rule.crosspost_subreddit?.is_nsfw !== undefined) {
            if (!post.crosspostParentId) {
                return;
            }
            const crossPost = await this.getPostById(post.crosspostParentId);

            if (rule.crosspost_subreddit.search_conditions !== undefined) {
                const crosspostSubredditMatches = anySearchConditionMatchesInput(crossPost.subredditName, rule.crosspost_subreddit.search_conditions);
                if (!crosspostSubredditMatches) {
                    this.log(`${post.id} does not match crosspost_subreddit search conditions (${rule.crosspost_subreddit.search_conditions.map(condition => condition.searchField).join(", ")}).`, checkContext);
                    return;
                }
            }

            if (rule.crosspost_subreddit.is_nsfw !== undefined) {
                const isCrosspostSubredditNSFW = await isSubredditNSFW(crossPost.subredditName);
                if (isCrosspostSubredditNSFW !== rule.crosspost_subreddit.is_nsfw) {
                    this.log(`${post.id} does not match crosspost_subreddit is_nsfw condition (${rule.crosspost_subreddit.is_nsfw}).`, checkContext);
                    return;
                }
            }
        }

        if (rule.author) {
            const authorMatches = await this.authorMatchesCondition(post.authorName, post.id, rule.author);
            if (!authorMatches) {
                this.log(`${post.id} does not match author condition.`, checkContext);
                return;
            }
            matches.push(...authorMatches);
        }

        return matches;
    }

    async checkCommentAgainstCondition (comment: CommentV2 | Comment, condition: PostOrCommentCondition, authorName: string, checkContext?: string): Promise<Matches[] | undefined> {
        const matches: Matches[] = [];

        const commentBody = condition.ignore_blockquotes ? this.getTextWithoutBlockquotes(comment.body) : comment.body;

        if (condition.standard !== undefined) {
            if (!commentMatchesStandardCondition(commentBody, condition.standard)) {
                this.log(`${comment.id} does not match standard condition (${condition.standard}).`, checkContext);
                return;
            }
        }

        if (condition.reports !== undefined) {
            if (comment.numReports < condition.reports) {
                this.log(`${comment.id} does not match reports condition (${condition.reports}).`, checkContext);
                return;
            }
        }

        if (condition.total_reports !== undefined) {
            const totalReports = await getTotalReports(comment.id as T1);
            const meetsThreshold = meetsNumericThreshold(totalReports, condition.total_reports);
            if (!meetsThreshold) {
                this.log(`${comment.id} does not match total_reports condition (${condition.total_reports}).`, checkContext);
                return;
            }
        }

        if (condition.body_shorter_than !== undefined) {
            if (commentBody.length >= condition.body_shorter_than) {
                this.log(`${comment.id} does not match body_shorter_than condition (${condition.body_shorter_than}).`, checkContext);
                return;
            }
        }

        if (condition.paragraph_count !== undefined) {
            const paragraphCount = this.getParagraphCount(commentBody);
            const meetsThreshold = meetsNumericThreshold(paragraphCount, condition.paragraph_count);
            if (!meetsThreshold) {
                this.log(`${comment.id} does not match paragraph_count condition (${condition.paragraph_count}).`, checkContext);
                return;
            }
        }

        if (condition.body_longer_than !== undefined) {
            if (commentBody.length <= condition.body_longer_than) {
                this.log(`${comment.id} does not match body_longer_than condition (${condition.body_longer_than}).`, checkContext);
                return;
            }
        }

        if (condition.is_top_level !== undefined) {
            const isTopLevel = isT3(comment.parentId);
            if (isTopLevel !== condition.is_top_level) {
                this.log(`${comment.id} does not match is_top_level condition (${condition.is_top_level}).`, checkContext);
                return;
            }
        }

        if (condition.past_archive_date !== undefined) {
            const parentSubmission = await this.getPostById(comment.postId as T3);
            const isPastArchiveDate = parentSubmission.createdAt < subMonths(new Date(), 18);
            if (isPastArchiveDate !== condition.past_archive_date) {
                this.log(`${comment.id} does not match past_archive_date condition (${condition.past_archive_date}).`, checkContext);
                return;
            }
        }

        if (condition.comment_crowd_control_collapsed !== undefined) {
            if (comment.collapsedBecauseCrowdControl !== condition.comment_crowd_control_collapsed) {
                this.log(`${comment.id} does not match comment_crowd_control_collapsed condition (${condition.comment_crowd_control_collapsed}).`, checkContext);
                return;
            }
        }

        if (condition.age !== undefined) {
            const meetsThreshold = meetsDateThreshold(comment.createdAt, condition.age);
            if (!meetsThreshold) {
                this.log(`${comment.id} does not match age condition (${condition.age}).`, checkContext);
                return;
            }
        }

        // Search conditions
        const searchFields: Record<string, string | string[]> = {
            id: comment.id,
            body: commentBody,
        };

        const distinctSearchFields = this.getDistinctSearchFields(condition.search_conditions ?? []);

        if (distinctSearchFields.has("user_report_reason")) {
            if ("userReportReasons" in comment && comment.userReportReasons.length > 0) {
                searchFields.user_report_reason = comment.userReportReasons;
            } else if (comment.numReports > 0) {
                const fullComment = await this.getCommentById(comment.id as T1);
                if (fullComment.userReportReasons.length > 0) {
                    searchFields.user_report_reason = fullComment.userReportReasons;
                }
            }
        }

        if (distinctSearchFields.has("mod_report_reason")) {
            if ("modReports" in comment && comment.modReports.length > 0) {
                searchFields.mod_report_reason = comment.modReports.map(report => report.reason);
            } else if (comment.numReports > 0) {
                const fullComment = await this.getCommentById(comment.id as T1);
                if (fullComment.modReports.length > 0) {
                    searchFields.mod_report_reason = fullComment.modReports.map(report => report.reason);
                }
            }
        }

        const searchMatches = searchConditionsMatchInput(searchFields, condition.search_conditions ?? []);
        if (!searchMatches) {
            this.log(`${comment.id} does not match search conditions (${condition.search_conditions?.map(condition => condition.searchField).join(", ")}).`, checkContext);
            return;
        }
        matches.push(...searchMatches);

        if (condition.author) {
            const authorMatches = await this.authorMatchesCondition(authorName, comment.id as T1, condition.author);
            if (!authorMatches) {
                this.log(`${comment.id} does not match author condition.`, checkContext);
                return;
            }
            matches.push(...authorMatches);

            if (condition.author.is_submitter !== undefined) {
                const parentSubmission = await this.getPostById(comment.postId as T3);
                if (condition.author.is_submitter !== (parentSubmission.authorName === authorName)) {
                    this.log(`${comment.id} does not match is_submitter condition (${condition.author.is_submitter}).`, checkContext);
                    return;
                }
            }
        }

        if (condition.is_edited !== undefined) {
            const fullCommentObject = await this.getCommentById(comment.id as T1);
            if (fullCommentObject.edited !== condition.is_edited) {
                this.log(`${comment.id} does not match is_edited condition (${condition.is_edited}).`, checkContext);
                return;
            }
        }

        if (condition.is_locked !== undefined) {
            const fullCommentObject = await this.getCommentById(comment.id as T1);
            if (fullCommentObject.locked !== condition.is_locked) {
                this.log(`${comment.id} does not match is_locked condition (${condition.is_locked}).`, checkContext);
                return;
            }
        }

        if (condition.is_approved !== undefined) {
            const fullCommentObject = await this.getCommentById(comment.id as T1);
            if (fullCommentObject.approved !== condition.is_approved) {
                this.log(`${comment.id} does not match is_approved condition (${condition.is_approved}).`, checkContext);
                return;
            }
        }

        return matches;
    }

    public async checkComment (comment: CommentV2 | Comment, authorName: string): Promise<AutomodMatch[]> {
        if (this.rules.length === 0) {
            return [];
        }

        if ("approved" in comment) {
            // This must be a full comment object, not a CommentV2. Cache it.
            this.comments[comment.id] ??= comment;
        }

        const results: AutomodMatch[] = [];

        for (const rule of this.rules) {
            if (rule.type !== undefined && rule.type !== "any" && rule.type !== "comment") {
                continue;
            }

            this.verboseLogs = rule.verbose_logs ?? false;
            this.setupVerboseLogging(rule);

            if (!await this.isMatchingDayOfWeek(rule)) {
                this.log(`Skipping rule ${rule.friendly_name ?? "Unnamed rule"} because it does not match the current day of the week.`);
                continue;
            }

            const matches = await this.checkCommentAgainstCondition(comment, rule, authorName);
            if (!matches) {
                continue;
            }

            // Parent submissions
            if (rule.parent_submission !== undefined) {
                const parentSubmission = await this.getPostById(comment.postId as T3);
                if (!await this.checkPostAgainstCondition(parentSubmission, rule.parent_submission, "parentSubmission")) {
                    this.log(`${comment.id} does not match parent_submission condition.`);
                    continue;
                }
            }

            if (rule.parent_comment !== undefined) {
                if (isT3(comment.parentId)) {
                    this.log(`${comment.id} does not match parent_comment condition because it is a top-level comment.`);
                    continue;
                }

                const parentComment = await this.getCommentById(comment.parentId as T1);
                if (!await this.checkCommentAgainstCondition(parentComment, rule.parent_comment, parentComment.authorName, "parentComment")) {
                    this.log(`${comment.id} does not match parent_comment condition.`);
                    continue;
                }
            }

            if (rule.moderators_exempt !== false) {
                if (await this.getIsUserModerator(authorName)) {
                    console.log(`Skipping ${comment.id} because author is a moderator and rule does not exempt moderators.`);
                    continue;
                }
            }

            console.log(`Rule matched for ${comment.id}: ${rule.friendly_name ?? "Unnamed rule"}`);

            results.push({ rule, matches });
            this.recordMatchForVerboseLogging(await this.getCommentById(comment.id as T1), { rule, matches });

            if (this.shouldStop(rule)) {
                console.log(`Stopping further rule checks for ${comment.id} because rule has stop_on_match set to true or action is remove/spam/filter.`);
                break;
            }
        }

        if (results.length > 0) {
            let realComment: Comment;
            if (!("authorName" in comment)) {
                realComment = await this.getCommentById(comment.id as T1);
            } else {
                realComment = comment;
            }

            if (realComment.authorName === "[deleted]") {
                this.log(`Comment ${realComment.id} author is deleted.`);
                return [];
            }
        }

        await this.sendVerboseLogs();

        return results;
    }

    public async checkPost (postId: T3): Promise<AutomodMatch[]> {
        if (this.rules.length === 0) {
            return [];
        }

        const results: AutomodMatch[] = [];

        for (const rule of this.rules) {
            if (rule.type === "comment") {
                continue;
            }

            this.verboseLogs = rule.verbose_logs ?? false;
            this.setupVerboseLogging(rule);

            if (!await this.isMatchingDayOfWeek(rule)) {
                this.log(`Skipping rule ${rule.friendly_name ?? "Unnamed rule"} because it does not match the current day of the week.`);
                continue;
            }

            const post = await this.getPostById(postId);
            if (post.authorName === "[deleted]") {
                this.log(`Post ${post.id} author is deleted.`);
                continue;
            }

            const isSelfPost = post.url.includes(post.permalink);

            if (rule.type === "text submission" && !isSelfPost) {
                this.log(`${post.id} does not match text submission condition because it is not a self post.`);
                continue;
            }

            if (rule.type === "link submission" && isSelfPost) {
                this.log(`${post.id} does not match link submission condition because it is a self post.`);
                continue;
            }

            if (rule.type === "crosspost submission" && !post.crosspostParentId) {
                this.log(`${post.id} does not match crosspost submission condition because it is not a crosspost.`);
                continue;
            }

            if (rule.type === "gallery submission" && post.gallery.length === 0) {
                this.log(`${post.id} does not match gallery submission condition because it is not a gallery.`);
                continue;
            }

            if (rule.type === "poll submission" && !post.pollData) {
                this.log(`${post.id} does not match poll submission condition because it is not a poll.`);
                continue;
            }

            const matches = await this.checkPostAgainstCondition(post, rule);
            if (!matches) {
                continue;
            }

            if (rule.moderators_exempt !== false) {
                if (await this.getIsUserModerator(post.authorName)) {
                    console.log(`Skipping ${post.id} because author is a moderator and rule does not exempt moderators.`);
                    continue;
                }
            }

            console.log(`Rule matched for ${post.id}: ${rule.friendly_name ?? "Unnamed rule"}`);

            results.push({ rule, matches });
            this.recordMatchForVerboseLogging(post, { rule, matches });

            if (this.shouldStop(rule)) {
                console.log(`Stopping further rule checks for ${post.id} because rule has stop_on_match set to true or action is remove/spam/filter.`);
                break;
            }
        }

        await this.sendVerboseLogs();

        return results;
    }

    private setupVerboseLogging (rule: AutomodRule) {
        this.verboseLogs = rule.verbose_logs ?? false;
        this.logToWebhookRuleName = rule.log_to_webhook === "verbose" && rule.friendly_name ? rule.friendly_name : undefined;
    }

    private recordMatchForVerboseLogging (target: Post | Comment, match: AutomodMatch) {
        if (!match.rule.friendly_name || !match.rule.log_to_webhook) {
            return;
        }

        const output: string[] = [];

        if (isT3(target.id) && "title" in target) {
            output.push(`A post titled "[${markdownEscape(target.title)}](https://reddit.com${target.permalink})" matched rule ${match.rule.friendly_name}`);
        } else {
            output.push(`A [comment](https://reddit.com${target.permalink}) matched rule ${match.rule.friendly_name}`);
        }

        for (const matchDetail of match.matches) {
            output.push(`- ${matchDetail.category}: ${matchDetail.matches.join(", ")}`);
        }

        this.verboseLogOutput.set(match.rule.friendly_name, output);
    }

    async replaceThingIds (input: string): Promise<string> {
        const thingIdRegex = /t[13]_[a-z0-9]+/gm;
        const matches = input.matchAll(thingIdRegex);
        let output = input;
        for (const match of matches) {
            const thingId = match[0];
            if (isT3(thingId)) {
                output = output.replace(thingId, `[post](https://redd.it/${thingId.substring(3)})`);
            } else if (isT1(thingId)) {
                const comment = await this.getCommentById(thingId);
                output = output.replace(thingId, `[comment](https://reddit.com/r/${comment.subredditName}/comments/${comment.postId.substring(3)}/-/${thingId.substring(3)})`);
            }
        }
        return output;
    }

    private async sendVerboseLogs () {
        if (this.verboseLogOutput.size === 0) {
            return;
        }

        const appSettings = await settings.getAll();

        let webhookUrl = appSettings[AppSetting.LoggingWebhookUrl] as string | undefined;
        if (webhookUrl === undefined || webhookUrl === "") {
            webhookUrl = appSettings[AppSetting.DiscordOrSlackWebhookUrl] as string | undefined;
        }

        if (!webhookUrl) {
            console.log("No webhook URL configured for verbose logs.");
            return;
        }

        let output = "";
        for (const [, logOutput] of this.verboseLogOutput.entries()) {
            if (logOutput.length === 0) {
                continue;
            }
            output += (await Promise.all(logOutput.map(line => this.replaceThingIds(line)))).join("\n") + "\n\n";
        }

        if (output) {
            await sendMessageToWebhook(webhookUrl, output);
        }
    }
}
