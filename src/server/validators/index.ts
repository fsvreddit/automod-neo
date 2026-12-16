import { DevvitRouteDefinition, DevvitRouteType } from "devvit-routes-helper";
import { validateAutomodSetting } from "./validateAutomod.js";
import { validateDiscordOrSlackWebhook } from "./validateDiscordOrSlackWebhook.js";
import { validateTimeZone } from "./validateTimeZone.js";

export const validatorRoutes: DevvitRouteDefinition = [
    {
        type: DevvitRouteType.SettingsValidator,
        path: "/internal/validators/validate-automod-setting",
        handler: validateAutomodSetting,
    },
    {
        type: DevvitRouteType.SettingsValidator,
        path: "/internal/validators/validate-discord-or-slack-webhook",
        handler: validateDiscordOrSlackWebhook,
    },
    {
        type: DevvitRouteType.SettingsValidator,
        path: "/internal/validators/validate-time-zone",
        handler: validateTimeZone,
    },
];
