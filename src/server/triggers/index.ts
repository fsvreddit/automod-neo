import { DevvitRouteDefinition, DevvitRouteType } from "devvit-routes-helper";
import { handleAppInstall } from "./handleAppInstall.js";
import { handleAppUpgrade } from "./handleAppUpgrade.js";
import { handleCommentReport } from "./handleCommentReport.js";
import { handleCommentSubmit } from "./handleCommentSubmit.js";
import { handleCommentUpdate } from "./handleCommentUpdate.js";
import { handleModAction } from "./handleModAction.js";
import { handlePostReport } from "./handlePostReport.js";
import { handlePostSubmit } from "./handlePostSubmit.js";
import { handlePostUpdate } from "./handlePostUpdate.js";

export * from "./handleAppInstall.js";
export * from "./handleAppUpgrade.js";
export * from "./handleCommentReport.js";
export * from "./handleCommentSubmit.js";
export * from "./handleCommentUpdate.js";
export * from "./handleModAction.js";
export * from "./handlePostReport.js";
export * from "./handlePostSubmit.js";
export * from "./handlePostUpdate.js";

export const triggerRoutes: DevvitRouteDefinition = [
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onAppInstall",
        path: "/internal/triggers/on-app-install",
        handler: handleAppInstall,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onAppUpgrade",
        path: "/internal/triggers/on-app-upgrade",
        handler: handleAppUpgrade,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onCommentReport",
        path: "/internal/triggers/on-comment-report",
        handler: handleCommentReport,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onCommentSubmit",
        path: "/internal/triggers/on-comment-submit",
        handler: handleCommentSubmit,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onCommentUpdate",
        path: "/internal/triggers/on-comment-update",
        handler: handleCommentUpdate,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onModAction",
        path: "/internal/triggers/on-mod-action",
        handler: handleModAction,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onPostReport",
        path: "/internal/triggers/on-post-report",
        handler: handlePostReport,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onPostSubmit",
        path: "/internal/triggers/on-post-submit",
        handler: handlePostSubmit,
    },
    {
        type: DevvitRouteType.Trigger,
        triggerType: "onPostUpdate",
        path: "/internal/triggers/on-post-update",
        handler: handlePostUpdate,
    },
];
