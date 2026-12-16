import { Comment, Post, User } from "@devvit/web/server";

export type SearchMethod = "includes-word" | "includes" | "starts-with" | "ends-with" | "domain" | "full-exact" | "full-text";

export interface SearchOption {
    search_method: SearchMethod;
    case_sensitive: boolean;
    negate: boolean;
    regex?: boolean;
}

type PostSearchField = "id" | "title" | "body" | "domain" | "url" | "poll_option_text" | "flair_text" | "flair_css_class" | "flair_template_id" | "crosspost_title" | "media_author" | "media_author_url" | "media_title" | "user_report_reason" | "mod_report_reason";
type CommentSearchField = "id" | "body" | "user_report_reason" | "mod_report_reason";
type AuthorSearchField = "id" | "name" | "flair_text" | "flair_css_class" | "flair_template_id" | "display_name" | "bio_text" | "social_links" | "social_link_title";
type SubredditSearchField = "name";

export type SearchField = PostSearchField | CommentSearchField | AuthorSearchField | SubredditSearchField;

export interface SearchableText {
    searchField: SearchField[];
    text: string[];
    options: SearchOption;
    tag?: string;
}

export interface SetFlairActionDictionary {
    text?: string;
    css_class?: string;
    template_id?: string;
}

export interface Author {
    search_conditions?: SearchableText[];
    comment_karma?: string;
    post_karma?: string;
    combined_karma?: string;
    comment_subreddit_karma?: string;
    post_subreddit_karma?: string;
    combined_subreddit_karma?: string;
    account_age?: string;
    satisfy_any_threshold?: boolean;
    has_verified_email?: boolean;
    is_nsfw?: boolean;
    is_gold?: boolean;
    is_submitter?: boolean;
    is_contributor?: boolean;
    is_moderator?: boolean;
    is_banned?: boolean;

    set_flair?: string | string[] | SetFlairActionDictionary;
    overwrite_flair?: boolean;
}

export interface Subreddit {
    search_conditions?: SearchableText[];
    is_nsfw?: boolean;
}

export type StandardCondition = "image hosting sites" | "direct image links" | "video hosting sites" | "streaming sites" | "crowdfunding sites" | "meme generator sites" | "facebook links" | "amazon affiliate links";

export interface PostOrCommentCondition {
    // Search checks
    standard?: StandardCondition;
    search_conditions?: SearchableText[];
    ignore_blockquotes?: boolean;

    // Non-searching checks
    reports?: number;
    total_reports?: string;
    is_approved?: boolean;
    body_longer_than?: number;
    body_shorter_than?: number;
    paragraph_count?: string;
    is_nsfw?: boolean; // Posts only
    is_edited?: boolean;
    is_locked?: boolean;
    is_poll?: boolean; // Posts only
    is_gallery?: boolean; // Posts only
    poll_option_count?: string; // Posts only
    age?: string;
    past_archive_date?: boolean;
    is_top_level?: boolean; // Comments only
    comment_crowd_control_collapsed?: boolean; // Comments only
    comment_count?: string; // Posts only
    image_count?: string; // Posts only

    // Author checks
    author?: Author;

    // Subreddit checks
    subreddit?: Subreddit;

    // Post-specific cross-post checks
    crosspost_id?: string[];
    crosspost_author?: Author;
    crosspost_subreddit?: Subreddit;

    // Comment-specific checks
    parent_submission?: PostOrCommentCondition; // Comments only
    parent_comment?: PostOrCommentCondition; // Comments only

    // Actions
    action?: "approve" | "remove" | "report" | "spam" | "filter";
    action_reason?: string;
    report_reason?: string;
    comment?: string;
    comment_locked?: boolean;
    comment_stickied?: boolean;
    set_flair?: string | string[] | SetFlairActionDictionary;
    overwrite_flair?: boolean;
    set_sticky?: boolean | 1 | 2 | 3 | 4;
    set_nsfw?: boolean;
    set_spoiler?: boolean;
    set_contest_mode?: boolean;
    set_original_content?: boolean;
    set_suggested_sort?: "best" | "new" | "qa" | "top" | "controversial" | "hot" | "old" | "random" | "blank";
    set_locked?: boolean;
    set_post_crowd_control_level?: "OFF" | "LENIENT" | "MEDIUM" | "STRICT";
}

export type AutomodRule = PostOrCommentCondition & {
    friendly_name?: string;
    verbose_logs?: boolean;

    // Top-level checks/actions
    type?: "comment" | "submission" | "text submission" | "link submission" | "crosspost submission" | "poll submission" | "gallery submission" | "any";
    priority?: number;
    day_of_week?: ("monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday" | "weekday" | "weekend")[];
    "~day_of_week"?: ("monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday" | "weekday" | "weekend")[];
    moderators_exempt?: boolean;

    // Actions
    modmail?: string;
    modmail_subject?: string;
    message?: string;
    message_subject?: string;
    discord_alert?: string;
    alert_webhook?: string;
    uppercase_footer?: boolean;
    log_to_webhook?: "matches" | "verbose";

    // Behaviour modifiers
    stop_on_match?: boolean;
};

export interface Matches {
    category: string;
    matches: string[];
};

export interface AutomodMatch {
    rule: AutomodRule;
    matches: Matches[];
}

export interface CommentToAdd {
    ruleName: string;
    text: string;
    shouldLock: boolean;
    shouldSticky: boolean;
    uppercaseFooter: boolean;
}

export interface RedditData {
    posts: Record<string, Post>;
    comments: Record<string, Comment>;
    users: Record<string, User>;
}
