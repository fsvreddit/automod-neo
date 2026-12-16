import { DevvitRouteDefinition, DevvitRouteType } from "devvit-routes-helper";
import { SchedulerJob } from "../core/schedulerJobs.js";
import { handleCacheRules } from "./cacheRules.js";
import { handleProcessCommentQueue } from "./processCommentQueue.js";
import { handleSaveRulesToWikiJob } from "./saveRulesToWiki.js";
import { handleUpgradeNotifier } from "@fsvreddit/fsv-devvit-web-helpers";

export type { CacheRulesJobData } from "./cacheRules.js";
export type { CommentQueueJobData } from "./processCommentQueue.js";
export type { SaveRulesToWikiJobData } from "./saveRulesToWiki.js";

export const taskRoutes: DevvitRouteDefinition = [
    {
        type: DevvitRouteType.Task,
        jobName: SchedulerJob.CacheRules,
        path: "/internal/tasks/cache-rules",
        handler: handleCacheRules,
    },
    {
        type: DevvitRouteType.Task,
        jobName: SchedulerJob.ProcessCommentQueue,
        path: "/internal/tasks/process-comment-queue",
        handler: handleProcessCommentQueue,
    },
    {
        type: DevvitRouteType.Task,
        jobName: SchedulerJob.SaveRulesToWiki,
        path: "/internal/tasks/save-rules-to-wiki",
        handler: handleSaveRulesToWikiJob,
    },
    {
        type: DevvitRouteType.Task,
        jobName: SchedulerJob.CheckForUpdates,
        path: "/internal/tasks/check-for-updates",
        handler: handleUpgradeNotifier,
    },
];
